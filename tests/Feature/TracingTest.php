<?php

namespace Tests\Feature;

use ArrayObject;
use Illuminate\Support\Str;
use OpenTelemetry\API\Trace\StatusCode;
use OpenTelemetry\SDK\Trace\SpanDataInterface;
use OpenTelemetry\SDK\Trace\SpanExporter\InMemoryExporter;
use OpenTelemetry\SDK\Trace\SpanExporterInterface;
use OpenTelemetry\SDK\Trace\TracerProviderInterface;
use Tests\TestCase;

class TracingTest extends TestCase
{
    /** @var ArrayObject<int, SpanDataInterface> */
    private ArrayObject $spans;

    protected function setUp(): void
    {
        parent::setUp();
        $this->spans = new ArrayObject;
        $this->app->instance(SpanExporterInterface::class, new InMemoryExporter($this->spans));
    }

    public function test_one_trace_holds_the_request_and_its_queries_and_its_id_goes_with_the_event(): void
    {
        $id = (string) Str::uuid();
        $this->get('/readyz');
        $this->postJson('/dev/ping', ['id' => $id], ['User-Agent' => 'someone'])->assertStatus(202);

        $spans = array_values($this->spans->getArrayCopy());
        $request = array_pop($spans); // it ends last
        $this->assertNotNull($request);

        $this->assertSame('POST /dev/ping', $request->getName());
        $this->assertEquals(
            ['http.request.method' => 'POST', 'http.route' => '/dev/ping', 'http.response.status_code' => 202],
            $request->getAttributes()->toArray(),
        );
        $this->assertSame(
            ['INSERT dev_ping', 'SELECT dev_ping', 'UPDATE dev_ping', 'INSERT outbox'],
            array_map(fn (SpanDataInterface $span) => $span->getName(), $spans),
        );
        foreach ($spans as $span) {
            $this->assertSame($request->getSpanId(), $span->getParentSpanId());
            $this->assertSame('postgresql', $span->getAttributes()->get('db.system.name'));
            $this->assertStringNotContainsString($id, serialize($span->getAttributes()->toArray()));
            $this->assertGreaterThan(0, $span->getEndEpochNanos() - $span->getStartEpochNanos());
        }
        // The last byte is a set of flags: 1 is sampled, 2 is a random trace id.
        $this->assertStringMatchesFormat(
            "00-{$request->getTraceId()}-{$request->getSpanId()}-0%d",
            $this->outbox($id)->sole()->traceparent,
        );
    }

    public function test_a_command_sends_its_spans_before_they_fill_the_memory(): void
    {
        $tracer = $this->app->make(TracerProviderInterface::class)->getTracer('test');
        for ($i = 0; $i < 600; $i++) {
            $tracer->spanBuilder('event')->startSpan()->end();
        }

        $this->assertCount(512, $this->spans);
    }

    public function test_a_failed_request_is_an_error_and_an_unknown_path_is_not_a_name(): void
    {
        $this->get('/product/7');
        $this->get('http://seller.ecm.test/');
        $this->app['db']->statement('RESET SESSION AUTHORIZATION');
        $this->app['db']->statement('REVOKE INSERT ON outbox FROM seller_app');
        $this->app['db']->statement('SET SESSION AUTHORIZATION seller_app');
        $this->postJson('/dev/ping', ['id' => (string) Str::uuid()])->assertStatus(500);

        $spans = array_values($this->spans->getArrayCopy());

        $this->assertSame('GET', $spans[0]->getName());
        $this->assertSame(StatusCode::STATUS_UNSET, $spans[0]->getStatus()->getCode());
        $this->assertSame('GET /', $spans[1]->getName());
        $this->assertSame(StatusCode::STATUS_ERROR, array_last($spans)?->getStatus()->getCode());
    }
}
