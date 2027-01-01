<?php

namespace Tests\Server;

use App\Console\Commands\WorkerCommand;
use Illuminate\Support\Str;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Process\Process;
use Tests\Kafka;
use Tests\TestDatabase;

/** The worker as its own process, started the way the image starts it. What it does with events is tested in the package inbox. */
class WorkerTest extends TestCase
{
    protected function setUp(): void
    {
        @unlink(WorkerCommand::HEALTH_FILE);
    }

    public function test_it_joins_its_group_skips_what_it_does_not_know_and_stops_in_time(): void
    {
        $worker = $this->worker();
        $worker->start();
        $this->waitUntil(fn () => is_file(WorkerCommand::HEALTH_FILE), $worker);
        foreach (Kafka::TOPICS as $topic) {
            Kafka::send($topic, 'nobody.knows.this', (string) Str::uuid7(), ['secret' => 'hunter2']);
        }
        $this->waitUntil(fn () => Kafka::unfinished() === 0, $worker);

        $start = microtime(true);
        $worker->signal(SIGTERM);
        $this->assertSame(0, $worker->wait());
        $this->assertLessThan(10, microtime(true) - $start);
        $this->assertJsonLines($worker);
    }

    public function test_it_is_not_ready_while_kafka_does_not_answer(): void
    {
        $worker = $this->worker(['KAFKA_BROKERS' => '127.0.0.1:9']);
        $worker->start();
        $this->waitUntil(fn () => str_contains($worker->getOutput(), 'Kafka client'), $worker);
        sleep(2);
        $this->assertTrue($worker->isRunning());
        $this->assertFileDoesNotExist(WorkerCommand::HEALTH_FILE);
        $worker->signal(SIGTERM);
        $this->assertSame(0, $worker->wait());
        $this->assertJsonLines($worker);
    }

    public function test_a_wrong_setting_stops_the_worker(): void
    {
        foreach ([['KAFKA_BROKERS', ''], ['KAFKA_USERNAME', false], ['KAFKA_PASSWORD_FILE', '/does/not/exist'],
            ['KAFKA_PASSWORD_FILE', TestDatabase::secretFile('')], ['DATABASE_URL_FILE', false]] as [$name, $value]) {
            $worker = $this->worker([$name => $value]);
            $worker->setTimeout(10)->run();
            $this->assertSame(1, $worker->getExitCode());
            $this->assertStringContainsString($name, json_decode($worker->getOutput(), true)['msg'] ?? '');
        }
    }

    /** @param  array<string, string|false>  $env */
    private function worker(array $env = []): Process
    {
        return new Process(
            ['php', 'artisan', 'app:start', '--', '/usr/local/bin/php', 'artisan', 'app:worker'],
            dirname(__DIR__, 2),
            $env + Kafka::settings() + ['APP_ENV' => 'dev', 'DATABASE_URL_FILE' => TestDatabase::shared()->urlFile('app')],
            timeout: null,
        );
    }

    private function assertJsonLines(Process $worker): void
    {
        $output = $worker->getOutput().$worker->getErrorOutput();
        $this->assertStringNotContainsString('hunter2', $output);
        $this->assertStringNotContainsString(Kafka::PASSWORD, $output);
        foreach (array_filter(explode("\n", $output)) as $line) {
            $this->assertIsArray(json_decode($line, true), $line);
        }
    }

    /** @param  callable(): bool  $done */
    private function waitUntil(callable $done, Process $worker): void
    {
        for ($end = microtime(true) + 30; ! $done(); usleep(100_000)) {
            clearstatcache();
            $this->assertTrue($worker->isRunning(), $worker->getOutput());
            $this->assertLessThan($end, microtime(true), $worker->getOutput());
        }
    }
}
