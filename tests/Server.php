<?php

namespace Tests;

use PHPUnit\Framework\Assert;
use Symfony\Component\Process\Process;

/** The service as its own process, started the way the image starts it. For what one PHP process cannot show. */
final class Server
{
    public readonly string $url;

    private readonly Process $process;

    /**
     * @param  array<string, string>  $env
     * @param  ?string  $directory  where Caddy finds public/index.php; null is this service
     */
    public function __construct(array $env = [], ?string $directory = null)
    {
        $port = random_int(20_000, 30_000);
        $this->url = "http://127.0.0.1:{$port}";
        $this->process = self::process($env + ['PORT' => (string) $port], $directory);
        $this->process->start();

        for ($i = 0; $i < 100 && $this->get('/healthz')['status'] !== 200; $i++) {
            Assert::assertTrue($this->process->isRunning(), $this->output());
            usleep(50_000);
        }
    }

    /**
     * Starts the service with settings it must refuse.
     *
     * @param  array<string, string|false>  $env  false removes a variable
     * @return array{int, string} exit code and output
     */
    public static function refuse(array $env): array
    {
        $process = self::process($env);
        $process->setTimeout(10)->run();

        return [(int) $process->getExitCode(), $process->getOutput().$process->getErrorOutput()];
    }

    public function stop(): int
    {
        $this->process->signal(SIGTERM);

        return $this->wait();
    }

    public function terminate(): void
    {
        $this->process->signal(SIGTERM);
    }

    public function wait(): int
    {
        return $this->process->wait();
    }

    public function output(): string
    {
        return $this->process->getOutput().$this->process->getErrorOutput();
    }

    /** @return array{status: int, type: string, body: string, seconds: float} */
    public function get(string $path): array
    {
        return $this->send([[$path, null]])[0];
    }

    /**
     * A GET with chosen request headers, which also returns the headers of the answer.
     *
     * @param  list<string>  $headers
     * @return array{status: int, headers: array<string, string>, body: string}
     */
    public function open(string $path, array $headers = []): array
    {
        $received = [];
        $handle = curl_init($this->url.$path);
        curl_setopt_array($handle, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_PATH_AS_IS => true,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_HEADERFUNCTION => function ($handle, string $line) use (&$received): int {
                if (str_contains($line, ': ')) {
                    [$name, $value] = explode(': ', trim($line), 2);
                    $received[strtolower($name)] = isset($received[strtolower($name)]) ? "twice: {$value}" : $value;
                }

                return strlen($line);
            },
        ]);
        $body = (string) curl_exec($handle);

        return ['status' => curl_getinfo($handle, CURLINFO_RESPONSE_CODE), 'headers' => $received, 'body' => $body];
    }

    /**
     * @param  string|array<string, mixed>  $body
     * @return array{status: int, type: string, body: string, seconds: float}
     */
    public function post(string $path, string|array $body): array
    {
        return $this->send([[$path, $body]])[0];
    }

    /**
     * Sends all requests at the same moment.
     *
     * @param  non-empty-list<array{string, string|array<string, mixed>|null}>  $requests  path and body
     * @param  ?callable(): void  $meanwhile  runs once, 0.3 seconds after the start
     * @return non-empty-list<array{status: int, type: string, body: string, seconds: float}>
     */
    public function send(array $requests, ?callable $meanwhile = null): array
    {
        $multi = curl_multi_init();
        $handles = [];
        foreach ($requests as [$path, $body]) {
            $handles[] = $handle = curl_init($this->url.$path);
            curl_setopt_array($handle, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 30]);
            if ($body !== null) {
                curl_setopt($handle, CURLOPT_POSTFIELDS, is_array($body) ? (string) json_encode($body) : $body);
                curl_setopt($handle, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
            }
            curl_multi_add_handle($multi, $handle);
        }

        $start = microtime(true);
        do {
            curl_multi_exec($multi, $running);
            curl_multi_select($multi, 0.05);
            if ($meanwhile && microtime(true) - $start > 0.3) {
                $meanwhile();
                $meanwhile = null;
            }
        } while ($running);

        return array_map(fn ($handle) => [
            'status' => curl_getinfo($handle, CURLINFO_RESPONSE_CODE),
            'type' => (string) curl_getinfo($handle, CURLINFO_CONTENT_TYPE),
            'body' => (string) curl_multi_getcontent($handle),
            'seconds' => curl_getinfo($handle, CURLINFO_TOTAL_TIME),
        ], $handles);
    }

    /**
     * Opens a POST whose body the test sends itself, as slowly as it wants.
     *
     * @return resource
     */
    public function openPost(string $path, int $length)
    {
        $client = stream_socket_client(str_replace('http:', 'tcp:', $this->url));
        Assert::assertIsResource($client);
        stream_set_timeout($client, 15);
        fwrite($client, "POST {$path} HTTP/1.1\r\nHost: seller\r\nContent-Type: application/json\r\n"
            ."Content-Length: {$length}\r\nConnection: close\r\n\r\n");

        return $client;
    }

    /** @param  array<string, string|false>  $env */
    private static function process(array $env, ?string $directory = null): Process
    {
        $app = dirname(__DIR__);

        return new Process(
            ['php', "{$app}/artisan", 'app:start', '--', '/usr/local/bin/frankenphp', 'run', '--config', "{$app}/Caddyfile"],
            $directory ?? $app,
            $env + ['APP_ENV' => 'dev', 'DATABASE_URL_FILE' => TestDatabase::shared()->urlFile('app')],
            timeout: null,
        );
    }
}
