<?php

namespace Tests\Feature;

use ArrayObject;
use Ecm\Inbox\Event;
use Ecm\Outbox\Outbox;
use Illuminate\Foundation\Testing\TestCase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use OpenTelemetry\SDK\Trace\SpanDataInterface;
use OpenTelemetry\SDK\Trace\SpanExporter\InMemoryExporter;
use OpenTelemetry\SDK\Trace\SpanExporterInterface;
use Tests\Kafka;
use Tests\TestDatabase;

/** The command in this process, with a handler of the test. The database is the real one of the app role, without a surrounding transaction. */
class WorkerTest extends TestCase
{
    public function test_an_event_is_handled_once_and_its_trace_goes_on_to_the_next_event(): void
    {
        /** @var ArrayObject<int, SpanDataInterface> $spans */
        $spans = new ArrayObject;
        $this->app->instance(SpanExporterInterface::class, new InMemoryExporter($spans));
        $kafka = Kafka::settings();
        config([
            'logging.default' => 'null',
            'database.connections.pgsql.url_file' => TestDatabase::shared()->urlFile('app'),
            'kafka.brokers' => $kafka['KAFKA_BROKERS'],
            'kafka.username' => $kafka['KAFKA_USERNAME'],
            'kafka.password_file' => $kafka['KAFKA_PASSWORD_FILE'],
            'kafka.handlers' => ['catalog.test.made' => StoreAPing::class, 'catalog.test.ended' => StopTheWorker::class],
        ]);
        DB::purge();
        [$id, $eventId] = [(string) Str::uuid(), (string) Str::uuid7()];
        $trace = '4bf92f3577b34da6a3ce929d0e0e4736';
        foreach ([1, 2] as $_) {
            Kafka::send('catalog.events', 'catalog.test.made', $eventId, ['id' => $id], "00-{$trace}-00f067aa0ba902b7-01");
        }
        Kafka::send('catalog.events', 'catalog.test.ended', (string) Str::uuid7(), []);

        $this->assertSame(0, Artisan::call('app:worker'));

        $this->assertSame([['version' => 1]], TestDatabase::shared()->rows('SELECT version FROM dev_ping WHERE id = ?', $id));
        $events = TestDatabase::shared()->rows('SELECT traceparent FROM outbox WHERE aggregate_id = ?', $id);
        $this->assertCount(1, $events);
        $received = array_values(array_filter($spans->getArrayCopy(), fn (SpanDataInterface $span) => $span->getTraceId() === $trace
            && $span->getName() === 'process catalog.events'));
        $this->assertCount(2, $received);
        $this->assertSame('00f067aa0ba902b7', $received[0]->getParentSpanId());
        $this->assertSame("00-{$trace}-{$received[0]->getSpanId()}-01", $events[0]['traceparent']);
        $this->assertSame(0, Kafka::unfinished());
    }
}

class StoreAPing
{
    public function __invoke(Event $event): bool
    {
        DB::table('dev_ping')->insert(['id' => $event->payload['id'], 'version' => 1]);
        Outbox::add('seller.test.stored', $event->payload['id'], 1, []);

        return true;
    }
}

class StopTheWorker
{
    public function __invoke(Event $event): bool
    {
        posix_kill((int) getmypid(), SIGTERM);

        return true;
    }
}
