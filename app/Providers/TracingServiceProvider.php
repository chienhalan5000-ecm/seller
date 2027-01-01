<?php

namespace App\Providers;

use App\Tracing\PausingExporter;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use OpenTelemetry\API\Common\Time\Clock;
use OpenTelemetry\API\LoggerHolder;
use OpenTelemetry\API\Trace\Span;
use OpenTelemetry\API\Trace\SpanKind;
use OpenTelemetry\Contrib\Otlp\OtlpHttpTransportFactory;
use OpenTelemetry\Contrib\Otlp\SpanExporter;
use OpenTelemetry\SDK\Common\Attribute\Attributes;
use OpenTelemetry\SDK\Resource\ResourceInfo;
use OpenTelemetry\SDK\Trace\SpanExporterInterface;
use OpenTelemetry\SDK\Trace\SpanProcessor\BatchSpanProcessor;
use OpenTelemetry\SDK\Trace\TracerProvider;
use OpenTelemetry\SDK\Trace\TracerProviderInterface;

class TracingServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(SpanExporterInterface::class, fn () => new PausingExporter(new SpanExporter(
            // The defaults are 10 seconds and 3 retries, about 40 seconds when the collector drops packets.
            (new OtlpHttpTransportFactory)->create(
                config('tracing.endpoint').'/v1/traces', 'application/x-protobuf', timeout: 0.5, maxRetries: 0,
            ),
        )));

        $this->app->singleton(TracerProviderInterface::class, fn () => TracerProvider::builder()
            // Not the default resource, which adds host name, command line and more.
            ->setResource(ResourceInfo::create(Attributes::create(['service.name' => config('tracing.service_name')])))
            // In a request only TraceRequest::terminate() sends, so nothing is sent while a client waits. The worker has no client,
            // and the 2048 spans that can wait here do not fit into its memory: it sends whenever it has 512.
            ->addSpanProcessor(new BatchSpanProcessor(
                $this->app->make(SpanExporterInterface::class), Clock::getDefault(), autoFlush: $this->app->runningInConsole(),
            ))
            ->build());
    }

    public function boot(): void
    {
        LoggerHolder::set($this->app->make('log'));
        Event::listen($this->recordQuery(...));
    }

    /** Laravel reports a query when it has succeeded. A failed one shows in the request span and in the log. */
    private function recordQuery(QueryExecuted $query): void
    {
        if (! Span::getCurrent()->isRecording()) {
            return;
        }

        $end = (int) (microtime(true) * 1e9);
        $operation = strtoupper(strtok($query->sql, " \n(") ?: 'QUERY');
        $table = preg_match('/\b(?:from|into|update)\s+"?(\w+)/i', $query->sql, $match) ? $match[1] : null;

        $this->app->make(TracerProviderInterface::class)->getTracer('seller')
            ->spanBuilder($table === null ? $operation : "{$operation} {$table}")
            ->setSpanKind(SpanKind::KIND_CLIENT)
            ->setStartTimestamp($end - (int) ($query->time * 1e6))
            ->setAttribute('db.system.name', 'postgresql')
            ->setAttribute('db.namespace', $query->connection->getDatabaseName())
            ->setAttribute('db.operation.name', $operation)
            ->setAttribute('db.collection.name', $table)
            ->startSpan()
            ->end($end);
    }
}
