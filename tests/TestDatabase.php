<?php

namespace Tests;

use PDO;
use RuntimeException;
use Symfony\Component\Process\Process;

/** A throwaway database with the roles and rights of the platform, migrated by dbmate. */
final class TestDatabase
{
    private const PASSWORD = 'not-a-secret-only-for-tests';

    private static ?self $shared = null;

    public readonly string $name;

    public readonly PDO $admin;

    public function __construct(bool $migrated = true)
    {
        $this->name = 'test_'.bin2hex(random_bytes(8));

        $root = self::connect(self::superuser());
        foreach (['seller_migrate', 'seller_app', 'seller_relay'] as $role) {
            $root->exec("DO $$ BEGIN CREATE ROLE {$role} LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$");
            $root->exec("ALTER ROLE {$role} PASSWORD '".self::PASSWORD."'");
        }
        $root->exec("ALTER ROLE seller_app SET statement_timeout = '5s'");
        $root->exec("CREATE DATABASE {$this->name}");

        $this->admin = self::connect($this->url());
        $this->admin->exec((string) file_get_contents(__DIR__.'/database.sql'));

        if ($migrated) {
            $this->migrate();
        }
    }

    public static function shared(): self
    {
        return self::$shared ??= new self;
    }

    /** @param  'migrate'|'app'|null  $role  null is the superuser */
    public function url(?string $role = null): string
    {
        ['host' => $host, 'user' => $user, 'pass' => $password] = self::parts(self::superuser());
        $login = $role ? "seller_{$role}:".self::PASSWORD : "{$user}:{$password}";

        return "postgres://{$login}@{$host}/{$this->name}?sslmode=disable";
    }

    /** @param  'migrate'|'app'|null  $role */
    public function urlFile(?string $role = null): string
    {
        return self::secretFile($this->url($role));
    }

    public static function secretFile(string $content): string
    {
        $path = (string) tempnam('/tmp', 'seller-test-');
        file_put_contents($path, $content);
        register_shutdown_function(fn () => @unlink($path));

        return $path;
    }

    public static function connect(string $url): PDO
    {
        ['host' => $host, 'user' => $user, 'pass' => $password, 'path' => $path] = self::parts($url);

        return new PDO("pgsql:host={$host};dbname=".ltrim($path, '/'), $user, $password);
    }

    /** @return array{host: string, user: string, pass: string, path: string} */
    private static function parts(string $url): array
    {
        return array_map(strval(...), (array) parse_url($url)) + ['host' => '', 'user' => '', 'pass' => '', 'path' => ''];
    }

    /** The packages first, then the tables of this service, as the migrate image does. */
    public function migrate(): void
    {
        foreach (['inbox', 'outbox'] as $package) {
            (new Process(
                ['sh', "vendor/chienhalan5000-ecm/{$package}/migrate.sh"],
                dirname(__DIR__),
                ['DATABASE_URL' => $this->url('migrate')],
            ))->mustRun();
        }
        $this->dbmate('migrate', '--strict');
    }

    public function dbmate(string ...$command): void
    {
        (new Process(
            ['dbmate', '--no-dump-schema', '--migration-lock', '--migrations-dir', 'db/migrations', ...$command],
            dirname(__DIR__),
            ['DATABASE_URL' => $this->url('migrate')],
        ))->mustRun();
    }

    /** @return list<array<string, mixed>> */
    public function rows(string $sql, mixed ...$values): array
    {
        $statement = $this->admin->prepare($sql);
        $statement->execute($values);

        return array_values($statement->fetchAll(PDO::FETCH_ASSOC));
    }

    public function drop(): void
    {
        self::connect(self::superuser())->exec("DROP DATABASE IF EXISTS {$this->name} WITH (FORCE)");
    }

    private static function superuser(): string
    {
        return getenv('TEST_DATABASE_URL')
            ?: throw new RuntimeException('TEST_DATABASE_URL is missing: a superuser of a throwaway PostgreSQL, see README.md');
    }
}
