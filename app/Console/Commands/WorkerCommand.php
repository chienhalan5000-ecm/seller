<?php

namespace App\Console\Commands;

use Ecm\Inbox\Consumer;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use OpenTelemetry\SDK\Trace\TracerProviderInterface;

/**
 * Receives the events of other services, in a container of its own with the image of the web server:
 * `php artisan app:start -- /usr/local/bin/php artisan app:worker`.
 */
class WorkerCommand extends Command
{
    /** Its age tells the health check in infra/compose/services/seller.yaml that the worker runs and is in its group. */
    public const HEALTH_FILE = '/tmp/worker-ready';

    protected $signature = 'app:worker';

    protected $description = 'Handle the events of other services until SIGTERM';

    public function handle(TracerProviderInterface $tracing): int
    {
        $file = config('kafka.password_file');
        $password = is_string($file) && is_readable($file) ? trim((string) file_get_contents($file)) : '';
        $wrong = array_keys(array_filter([
            'KAFKA_BROKERS' => ! config('kafka.brokers'),
            'KAFKA_USERNAME' => ! config('kafka.username'),
            'KAFKA_PASSWORD_FILE' => $password === '',
        ]));
        if ($wrong) {
            Log::error('Wrong settings: '.implode(', ', $wrong).' missing or empty');

            return self::FAILURE;
        }

        $consumer = new Consumer(
            config('kafka.brokers'), config('kafka.username'), $password, 'seller', config('kafka.topics'),
            array_map(fn (string $class) => app($class)(...), config('kafka.handlers')), $tracing,
        );
        $this->trap([SIGTERM, SIGINT], $consumer->stop(...));
        $consumer->run(function () use ($consumer, $tracing): void {
            $tracing->forceFlush();
            if ($consumer->ready()) {
                touch(self::HEALTH_FILE);
            }
        });

        return self::SUCCESS;
    }
}
