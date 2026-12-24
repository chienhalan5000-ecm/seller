<?php

namespace Tests\Server;

use Illuminate\Support\Str;
use PHPUnit\Framework\TestCase;
use Tests\Server;
use Tests\TestDatabase;

class ServerTest extends TestCase
{
    public function test_parallel_pings_of_one_id_get_versions_without_gaps_in_outbox_order(): void
    {
        $server = new Server;
        $id = (string) Str::uuid();

        $answers = $server->send(array_fill(0, 100, ['/dev/ping', ['id' => $id]]));

        $this->assertSame([202], array_values(array_unique(array_column($answers, 'status'))));
        $versions = array_map(fn (array $answer) => json_decode($answer['body'], true)['version'], $answers);
        sort($versions);
        $this->assertSame(range(1, 100), $versions);
        $events = TestDatabase::shared()->rows('SELECT version FROM outbox WHERE aggregate_id = ? ORDER BY id', $id);
        $this->assertSame(range(1, 100), array_column($events, 'version'));
        $server->stop();
    }

    public function test_the_sample_does_not_exist_in_production(): void
    {
        $server = new Server(['APP_ENV' => 'production']);

        $this->assertSame(200, $server->get('/readyz')['status']);
        $this->assertSame(404, $server->post('/dev/ping', ['id' => (string) Str::uuid()])['status']);
        $server->stop();
    }

    public function test_errors_before_laravel_are_problems_too(): void
    {
        $server = new Server;

        foreach ([
            [413, $server->post('/dev/ping', str_repeat('x', 1_100_000))],
            [404, $server->get('/')],
            [400, $server->get('/..%2f..%2fetc/passwd')],
            [400, $server->post('/..%2f..%2fetc/passwd', '{}')],
        ] as [$status, $answer]) {
            $this->assertSame([$status, 'application/problem+json'], [$answer['status'], $answer['type']]);
            $this->assertSame($status, json_decode($answer['body'], true)['status']);
        }
        $server->stop();
    }

    public function test_it_is_healthy_but_not_ready_while_the_database_does_not_answer(): void
    {
        // Port 9 refuses at once. 192.0.2.1 is reserved for documentation: nothing ever answers, so only a timeout helps.
        foreach (['127.0.0.1:9', '192.0.2.1'] as $host) {
            $server = new Server(['DATABASE_URL_FILE' => TestDatabase::secretFile("postgres://seller_app:hunter2@{$host}/seller_db")]);

            $this->assertSame(200, $server->get('/healthz')['status']);
            $answer = $server->get('/readyz');
            $this->assertSame([503, 'application/problem+json'], [$answer['status'], $answer['type']]);
            $this->assertLessThan(3, $answer['seconds']);
            $server->stop();
            $this->assertStringNotContainsString('hunter2', $server->output());
        }
    }

    public function test_slow_bodies_do_not_keep_other_requests_waiting(): void
    {
        $server = new Server;
        $slow = [];
        for ($i = 0; $i < 20; $i++) {
            $body = (string) json_encode(['id' => (string) Str::uuid()]);
            $slow[] = [$server->openPost('/dev/ping', strlen($body)), $body];
        }

        // One byte of every body, then two normal requests, until the bodies are complete.
        $seconds = [];
        foreach (range(0, strlen($slow[0][1]) - 1) as $byte) {
            foreach ($slow as [$client, $body]) {
                fwrite($client, $body[$byte]);
            }
            usleep(20_000);
            if ($byte % 10 === 5) {
                $seconds[] = $server->get('/readyz')['seconds'];
                $seconds[] = $server->post('/dev/ping', ['id' => (string) Str::uuid()])['seconds'];
            }
        }

        $this->assertLessThan(0.5, max(0, ...$seconds));
        foreach ($slow as [$client]) {
            $this->assertStringStartsWith('HTTP/1.1 202 ', (string) stream_get_contents($client));
        }
        $server->stop();
    }

    public function test_bodies_above_10_kb_have_16_places_and_10_seconds(): void
    {
        $server = new Server;
        $late = array_map(fn () => $server->openPost('/dev/ping', 10_000), range(1, 16));
        $late[] = $server->openPost('/dev/ping', 9_999);
        usleep(300_000);
        $ping = fn (int $length) => $server->post('/dev/ping', str_pad((string) json_encode(['id' => (string) Str::uuid()]), $length));

        $refused = $ping(10_000);
        $this->assertSame([503, 'application/problem+json'], [$refused['status'], $refused['type']]);
        $this->assertSame(202, $ping(9_999)['status']);

        foreach ($late as $client) {
            $answer = (string) stream_get_contents($client);
            $this->assertStringStartsWith('HTTP/1.1 408 ', $answer);
            $this->assertStringContainsString('application/problem+json', $answer);
        }
        $this->assertSame(202, $ping(10_000)['status']);
        $server->stop();
    }

    public function test_php_sees_the_same_client_with_and_without_a_body(): void
    {
        $directory = '/tmp/'.uniqid('seller-test-');
        mkdir("{$directory}/public", recursive: true);
        file_put_contents("{$directory}/public/index.php", '<?php echo json_encode($_SERVER);');
        $server = new Server(directory: $directory);

        $seen = [];
        foreach ([null, 5, 10_000] as $length) {
            $answer = file_get_contents("{$server->url}/a?b=1", context: stream_context_create(['http' => [
                'method' => 'POST',
                'header' => ['Content-Type: text/plain', 'X-Forwarded-For: 203.0.113.9', 'X-Forwarded-Proto: https',
                    'Cf-Connecting-Ip: 203.0.113.9', 'X-Peer: 203.0.113.66', 'traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01'],
                'content' => $length ? str_repeat('x', $length) : null,
            ]]));
            $seen[] = array_intersect_key((array) json_decode((string) $answer, true), array_flip([
                'REMOTE_ADDR', 'REQUEST_METHOD', 'REQUEST_URI', 'HTTP_HOST', 'HTTP_X_FORWARDED_PROTO', 'HTTP_CF_CONNECTING_IP',
                'HTTP_TRACEPARENT',
            ]));
            $this->assertStringStartsWith('203.0.113.9', json_decode((string) $answer, true)['HTTP_X_FORWARDED_FOR']);
        }

        $this->assertCount(7, $seen[0]);
        $this->assertSame('127.0.0.1', $seen[0]['REMOTE_ADDR']);
        $this->assertEquals([$seen[0], $seen[0]], [$seen[1], $seen[2]]);
        $server->stop();
        unlink("{$directory}/public/index.php");
        rmdir("{$directory}/public");
        rmdir($directory);
    }

    public function test_it_is_healthy_while_every_thread_is_busy(): void
    {
        $server = new Server;
        $id = $this->lockedPing($server);
        $healthy = $file = [];

        $answers = $server->send(
            array_fill(0, 6, ['/dev/ping', ['id' => $id]]),
            function () use ($server, &$healthy, &$file): void {
                $healthy = $server->get('/healthz');
                $file = $server->open('/build/assets/nothing.js'); // files do not wait for PHP either
                TestDatabase::shared()->admin->exec('COMMIT');
            },
        );

        $this->assertSame(200, $healthy['status']);
        $this->assertLessThan(0.2, $healthy['seconds']);
        $this->assertSame(404, $file['status']);
        $this->assertSame([202], array_values(array_unique(array_column($answers, 'status'))));
        $server->stop();
    }

    public function test_a_request_without_a_database_is_a_503(): void
    {
        $file = tempnam('/tmp', 'dsn');
        file_put_contents((string) $file, 'postgres://seller_app:x@127.0.0.1:1/seller_db');
        $server = new Server(['DATABASE_URL_FILE' => (string) $file]);

        [$answer] = $server->send([['/dev/ping', ['id' => (string) Str::uuid()]]]);

        $this->assertSame([503, 'application/problem+json'], [$answer['status'], $answer['type']]);
        $this->assertStringNotContainsString('127.0.0.1', (string) $answer['body']);
    }

    public function test_a_request_that_finds_no_free_thread_is_refused(): void
    {
        $server = new Server;
        $id = $this->lockedPing($server);
        $refused = [];

        $server->send(array_fill(0, 5, ['/dev/ping', ['id' => $id]]), function () use ($server, &$refused): void {
            $refused = $server->get('/readyz');
        });
        TestDatabase::shared()->admin->exec('ROLLBACK');

        $this->assertSame([503, 'application/problem+json'], [$refused['status'], $refused['type']]);
        $this->assertSame(503, json_decode((string) $refused['body'], true)['status']);
        $this->assertLessThan(4, $refused['seconds']);
        $server->stop();
    }

    public function test_it_finishes_the_running_request_on_sigterm_and_takes_no_new_one(): void
    {
        $server = new Server;
        $id = $this->lockedPing($server);
        $refused = [];

        [$answer] = $server->send([['/dev/ping', ['id' => $id]]], function () use ($server, &$refused): void {
            $server->terminate();
            usleep(300_000);
            $refused = $server->get('/healthz');
            TestDatabase::shared()->admin->exec('COMMIT');
        });

        $this->assertSame(0, $refused['status']);
        $this->assertSame(['id' => $id, 'version' => 2], json_decode($answer['body'], true));
        $this->assertSame(0, $server->wait());
    }

    public function test_it_stops_within_10_seconds_even_when_a_query_hangs(): void
    {
        $server = new Server;
        $id = $this->lockedPing($server);
        $start = 0.0;

        [$answer] = $server->send([['/dev/ping', ['id' => $id]]], function () use ($server, &$start): void {
            $start = microtime(true);
            $server->terminate();
        });

        $this->assertSame(500, $answer['status']); // PostgreSQL stops the statement after 5 seconds
        $this->assertSame(0, $server->wait());
        $this->assertLessThan(10, microtime(true) - $start);
        TestDatabase::shared()->admin->exec('ROLLBACK');
    }

    public function test_a_collector_that_drops_packets_does_not_slow_requests_down(): void
    {
        $pause = '/tmp/tracing-failed';
        @unlink($pause);
        $server = new Server(['OTEL_EXPORTER_OTLP_ENDPOINT' => 'http://192.0.2.1:4318']);
        $slowest = function (int $requests) use ($server): float {
            $seconds = [];
            for ($i = 0; $i < $requests; $i++) {
                $answer = $server->post('/dev/ping', ['id' => (string) Str::uuid()]);
                $this->assertSame(202, $answer['status']);
                $seconds[] = $answer['seconds'];
            }

            return max(0, ...$seconds);
        };

        // The first requests can find every thread waiting for the collector, for half a second.
        $this->assertLessThan(0.9, $slowest(10));
        $this->assertFileExists($pause);
        $this->assertLessThan(0.2, $slowest(20));

        // After the pause one request tries again while the others go on.
        touch($pause, time() - 60);
        $this->assertLessThan(0.2, $slowest(20));
        $server->stop();
        @unlink($pause);
    }

    public function test_it_logs_json_only(): void
    {
        $server = new Server(['DATABASE_URL_FILE' => TestDatabase::secretFile('postgres://seller_app:hunter2@127.0.0.1:9/seller_db')]);
        $server->post('/dev/ping', ['id' => (string) Str::uuid()]);
        $server->stop();

        $lines = array_filter(explode("\n", $server->output()));
        $this->assertNotEmpty($lines);
        foreach ($lines as $line) {
            $this->assertIsArray(json_decode($line, true), $line);
        }
    }

    /** Stores a row and locks it, so that the next ping of this id waits until the test commits. */
    private function lockedPing(Server $server): string
    {
        $id = (string) Str::uuid();
        $this->assertSame(202, $server->post('/dev/ping', ['id' => $id])['status']);
        TestDatabase::shared()->admin->exec('BEGIN');
        TestDatabase::shared()->rows('SELECT FROM dev_ping WHERE id = ? FOR UPDATE', $id);

        return $id;
    }
}
