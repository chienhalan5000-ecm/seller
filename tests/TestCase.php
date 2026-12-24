<?php

namespace Tests;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * For tests of the HTTP API inside this process. Each one runs in a transaction that is rolled back, and with the
 * rights of the app role. Never use RefreshDatabase: the schema belongs to dbmate.
 */
abstract class TestCase extends BaseTestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        config(['logging.default' => 'null']); // the log would mix with the output of PHPUnit
        DB::statement('SET SESSION AUTHORIZATION seller_app');
    }

    /**
     * The app role cannot read its own events, so this looks as superuser, in the same transaction.
     *
     * @return Collection<int, \stdClass>
     */
    protected function outbox(string $aggregateId): Collection
    {
        DB::statement('RESET SESSION AUTHORIZATION');
        $events = DB::table('outbox')->where('aggregate_id', $aggregateId)->orderBy('id')->get();
        DB::statement('SET SESSION AUTHORIZATION seller_app');

        return $events;
    }

    /** @param  TestResponse<Response>  $response */
    protected function assertProblem(TestResponse $response, int $status): void
    {
        $response->assertStatus($status)
            ->assertHeader('Content-Type', 'application/problem+json')
            ->assertJsonPath('status', $status);
        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}$/', $response->json('trace_id'));
    }
}
