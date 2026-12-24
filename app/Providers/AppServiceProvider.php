<?php

namespace App\Providers;

use Illuminate\Database\Connection;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\ConfigurationUrlParser;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        FormRequest::failOnUnknownFields();

        // Reads the secret when it connects, so the configuration, and a cache of it, never holds it.
        DB::extend('pgsql', function (array $config, string $name): Connection {
            $config['url'] = trim((string) file_get_contents($config['url_file']));

            return $this->app->make('db.factory')->make((new ConfigurationUrlParser)->parseConfiguration($config), $name);
        });

        // The schema belongs to dbmate. This stops `migrate:fresh`, and with it the RefreshDatabase trait of the tests.
        DB::prohibitDestructiveCommands();
    }
}
