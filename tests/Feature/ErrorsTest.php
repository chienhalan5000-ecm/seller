<?php

namespace Tests\Feature;

use App\Logging\JsonFormatter;
use App\Models\DevPing;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Monolog\Handler\TestHandler;
use Monolog\Logger;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ErrorsTest extends TestCase
{
    private const ID = '7b0f6a52-9d5e-4a53-8a52-3a0c0f0f6f11';

    /** @return array<string, array{string, string, string}> */
    public static function refused(): array
    {
        return [
            'unknown field' => ['/dev/ping', '{"id":"'.self::ID.'","version":7}', 'version: '],
            'wrong type' => ['/dev/ping', '{"id":7}', 'id: '],
            'malformed id' => ['/dev/ping', '{"id":"x"}', 'id: '],
            'missing field' => ['/dev/ping', '{}', 'id: '],
            'no body' => ['/dev/ping', '', 'id: '],
            'a list' => ['/dev/ping', '["x"]', 'id: '],
            'unknown query parameter' => ['/dev/ping?phone=1', '{"id":"'.self::ID.'"}', 'phone: '],
            'field sent as query parameter' => ['/dev/ping?id='.self::ID, '{}', 'id: '],
        ];
    }

    #[DataProvider('refused')]
    public function test_it_refuses_input_it_does_not_know(string $uri, string $body, string $error): void
    {
        $response = $this->call('POST', $uri, server: ['CONTENT_TYPE' => 'application/json'], content: $body);

        $this->assertProblem($response, 422);
        $this->assertStringContainsString($error, implode("\n", $response->json('errors')));
        $this->assertCount(0, $this->outbox(self::ID));
    }

    public function test_it_answers_400_when_the_body_is_not_json(): void
    {
        $this->assertProblem($this->call('POST', '/dev/ping', server: ['CONTENT_TYPE' => 'application/json'], content: '{"id":'), 400);
        $this->assertProblem($this->post('/dev/ping', ['id' => self::ID]), 400);
        $this->assertProblem($this->call('POST', '/dev/ping', server: ['CONTENT_TYPE' => 'text/plain'], content: 'id='.self::ID), 400);
    }

    public function test_errors_of_the_framework_are_problems_too(): void
    {
        $this->assertProblem($this->get('/nothing', ['Accept' => 'text/html']), 404);
        $this->assertProblem($this->get('/dev/ping', ['Accept' => 'text/html']), 405);
        $this->get('/dev/ping')->assertHeader('Allow', 'POST');
        $this->assertProblem($this->get('/%ff'), 400);
    }

    public function test_the_text_of_a_missing_model_stays_inside(): void
    {
        Route::get('/product', fn () => DevPing::query()->findOrFail(self::ID));

        $response = $this->get('/product');

        $this->assertProblem($response, 404);
        $this->assertStringNotContainsString('DevPing', (string) $response->getContent());
    }

    public function test_it_hides_the_cause_of_a_failure_and_logs_it_with_the_trace_id(): void
    {
        $log = new TestHandler;
        $log->setFormatter(new JsonFormatter);
        $logger = Log::getLogger();
        $this->assertInstanceOf(Logger::class, $logger);
        $logger->setHandlers([$log]);
        DB::statement('RESET SESSION AUTHORIZATION');
        DB::statement('ALTER TABLE dev_ping ADD CONSTRAINT secret_rule CHECK (version < 0)');
        DB::statement('SET SESSION AUTHORIZATION seller_app');
        $id = (string) Str::uuid();

        $response = $this->postJson('/dev/ping', ['id' => $id]);

        $this->assertProblem($response, 500);
        $this->assertSame(['type', 'title', 'status', 'trace_id'], array_keys($response->json()));

        $this->assertCount(1, $log->getRecords());
        $text = $log->getRecords()[0]->formatted;
        $this->assertStringEndsWith("}\n", $text);
        $line = json_decode($text, true);
        $this->assertSame('ERROR', $line['level']);
        $this->assertSame($response->json('trace_id'), $line['trace_id']);
        $this->assertMatchesRegularExpression('/^[0-9a-f]{16}$/', $line['span_id']);
        $this->assertSame('23514', $line['error']['code']); // SQLSTATE of a check violation
        $this->assertStringNotContainsString($id, $text); // PostgreSQL quotes column values in its texts
    }
}
