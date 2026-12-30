<?php

namespace Tests\Feature;

use PDOException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Tests\TestDatabase;

class MigrationsTest extends TestCase
{
    public function test_they_run_up_down_and_up_again(): void
    {
        $database = new TestDatabase(migrated: false);
        $all = ['dev_ping', 'outbox', 'outbox_migrations', 'schema_migrations'];

        $database->migrate();
        $this->assertSame($all, $this->tables($database));

        foreach ((array) glob('db/migrations/*.sql') as $_) {
            $database->dbmate('rollback');
        }
        $this->assertSame(['outbox', 'outbox_migrations', 'schema_migrations'], $this->tables($database));
        $this->assertSame([['proname' => 'outbox_maintain']], $database->rows("SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace"));

        $database->migrate();
        $this->assertSame($all, $this->tables($database));
        $database->drop();
    }

    /** @return list<array{string}> */
    public static function forbidden(): array
    {
        return [
            ['DELETE FROM schema_migrations'],
            ["INSERT INTO schema_migrations VALUES ('1')"],
            ['SELECT * FROM outbox_migrations'],
            ["INSERT INTO outbox_migrations VALUES ('1')"],
            ['SELECT * FROM outbox'],
            ['DELETE FROM outbox'],
            ['CREATE TABLE mine (id int)'],
        ];
    }

    #[DataProvider('forbidden')]
    public function test_the_app_role_may_not(string $statement): void
    {
        $this->expectException(PDOException::class);
        $this->expectExceptionMessage('SQLSTATE[42501]');

        TestDatabase::connect(TestDatabase::shared()->url('app'))->exec($statement);
    }

    /** @return list<string> */
    private function tables(TestDatabase $database): array
    {
        return array_column($database->rows(
            "SELECT relname FROM pg_class
             WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') AND NOT relispartition ORDER BY 1",
        ), 'relname');
    }
}
