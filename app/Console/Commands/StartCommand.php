<?php

namespace App\Console\Commands;

use Closure;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;

/**
 * The entry point of the container, for the web server and later for workers: `php artisan app:start -- <program>`.
 * It replaces itself with the program, so the program gets SIGTERM directly.
 */
class StartCommand extends Command
{
    protected $signature = 'app:start {program : Full path} {arguments?*}';

    protected $description = 'Check the settings, then become the given program';

    public function handle(): int
    {
        $settings = [
            'APP_ENV' => config('app.env'),
            'DATABASE_URL_FILE' => config('database.connections.pgsql.url_file'),
            'OTEL_SERVICE_NAME' => config('tracing.service_name'),
            'OTEL_EXPORTER_OTLP_ENDPOINT' => config('tracing.endpoint'),
            'PORT' => getenv('PORT') ?: null,
            'SELLER_HOST' => config('sites.seller'),
            'ADMIN_HOST' => config('sites.admin'),
        ];

        $validator = Validator::make($settings, [
            'APP_ENV' => ['required', 'in:dev,production'],
            'DATABASE_URL_FILE' => ['required', $this->holdsPostgresUrl(...)],
            'OTEL_SERVICE_NAME' => ['required'],
            'OTEL_EXPORTER_OTLP_ENDPOINT' => ['required', 'url:http,https'],
            'PORT' => ['nullable', 'integer', 'between:1,65535'],
            // Exactly as a browser sends it: only the name, in small letters.
            'SELLER_HOST' => ['required', 'regex:/^[a-z0-9.-]+$/'],
            'ADMIN_HOST' => ['required', 'regex:/^[a-z0-9.-]+$/', 'different:SELLER_HOST'],
        ], attributes: array_combine(array_keys($settings), array_keys($settings)));

        if ($validator->fails()) {
            Log::error('Wrong settings: '.implode(' ', $validator->errors()->all()));

            return self::FAILURE;
        }

        pcntl_exec($this->argument('program'), $this->argument('arguments'));

        return self::FAILURE; // reached only when the program cannot be started, which PHP has logged
    }

    /** The messages never quote the content of the file. */
    private function holdsPostgresUrl(string $name, mixed $path, Closure $fail): void
    {
        $url = is_string($path) && is_readable($path) ? trim((string) file_get_contents($path)) : null;

        if ($url === null) {
            $fail("The file named by {$name} cannot be read.");
        } elseif (! preg_match('~^postgres(ql)?://[^/]+/.~', $url) || ! parse_url($url)) {
            $fail("The file named by {$name} holds no postgres:// URL.");
        }
    }
}
