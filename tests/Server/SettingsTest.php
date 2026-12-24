<?php

namespace Tests\Server;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Process\Process;
use Tests\Server;
use Tests\TestDatabase;

class SettingsTest extends TestCase
{
    /** @return array<string, array{string, string|false}> */
    public static function wrong(): array
    {
        return [
            'environment missing' => ['APP_ENV', false],
            'environment unknown' => ['APP_ENV', 'staging'],
            'secret missing' => ['DATABASE_URL_FILE', false],
            'secret names no file' => ['DATABASE_URL_FILE', '/does/not/exist'],
            'secret empty' => ['DATABASE_URL_FILE', TestDatabase::secretFile('')],
            'secret is not a URL' => ['DATABASE_URL_FILE', TestDatabase::secretFile('hunter2')],
            'secret is for MySQL' => ['DATABASE_URL_FILE', TestDatabase::secretFile('mysql://seller_app:hunter2@db/seller_db')],
            'service name empty' => ['OTEL_SERVICE_NAME', ''],
            'endpoint missing' => ['OTEL_EXPORTER_OTLP_ENDPOINT', false],
            'endpoint without scheme' => ['OTEL_EXPORTER_OTLP_ENDPOINT', 'otel-collector:4318'],
            'port is not a number' => ['PORT', 'http'],
            'seller site missing' => ['SELLER_HOST', false],
            'seller site with a scheme' => ['SELLER_HOST', 'https://seller.ecm.test'],
            'admin site missing' => ['ADMIN_HOST', false],
            'admin site with a port' => ['ADMIN_HOST', 'admin.ecm.test:8080'],
            'admin site in capitals' => ['ADMIN_HOST', 'Admin.ecm.test'],
            'both sites on one host' => ['ADMIN_HOST', 'seller.ecm.test'],
        ];
    }

    #[DataProvider('wrong')]
    public function test_a_wrong_setting_stops_the_service(string $name, string|false $value): void
    {
        [$code, $output] = Server::refuse([$name => $value]);

        $this->assertSame(1, $code, $output);
        $line = json_decode($output, true); // one line, nothing else
        $this->assertSame('ERROR', $line['level'] ?? null, $output);
        $this->assertStringContainsString($name, $line['msg']);
        $this->assertStringNotContainsString('hunter2', $output);
    }

    public function test_a_config_cache_holds_no_secret(): void
    {
        $cache = '/tmp/seller-test-config.php';
        $process = new Process(['php', 'artisan', 'config:cache'], dirname(__DIR__, 2), [
            'APP_CONFIG_CACHE' => $cache,
            'DATABASE_URL_FILE' => TestDatabase::shared()->urlFile('app'),
        ]);
        $process->mustRun();

        $content = (string) file_get_contents($cache);
        unlink($cache);
        $this->assertStringContainsString('url_file', $content);
        $this->assertStringNotContainsString('not-a-secret-only-for-tests', $content);
    }
}
