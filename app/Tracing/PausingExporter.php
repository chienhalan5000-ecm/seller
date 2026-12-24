<?php

namespace App\Tracing;

use OpenTelemetry\SDK\Common\Future\CancellationInterface;
use OpenTelemetry\SDK\Common\Future\CompletedFuture;
use OpenTelemetry\SDK\Common\Future\FutureInterface;
use OpenTelemetry\SDK\Trace\SpanExporterInterface;

/**
 * Drops spans for 30 seconds after a failure. PHP sends them itself, after the answer but before it can take the next
 * request, so without the pause a collector that drops packets would cost every request a full timeout. The pause is a
 * file, because PHP forgets everything else between two requests.
 */
final class PausingExporter implements SpanExporterInterface
{
    private const PAUSE_SECONDS = 30;

    public function __construct(
        private readonly SpanExporterInterface $exporter,
        private readonly string $failureFile = '/tmp/tracing-failed',
    ) {}

    public function export(iterable $batch, ?CancellationInterface $cancellation = null): FutureInterface
    {
        clearstatcache(true, $this->failureFile);
        $failedAt = @filemtime($this->failureFile);

        if ($failedAt !== false) {
            if (time() - $failedAt < self::PAUSE_SECONDS) {
                return new CompletedFuture(false);
            }
            @touch($this->failureFile); // this request tries again, the others keep dropping
        }

        $sent = $this->exporter->export($batch, $cancellation)->await();

        if (! $sent) {
            @touch($this->failureFile);
        } elseif ($failedAt !== false) {
            @unlink($this->failureFile);
        }

        return new CompletedFuture($sent);
    }

    public function shutdown(?CancellationInterface $cancellation = null): bool
    {
        return $this->exporter->shutdown($cancellation);
    }

    public function forceFlush(?CancellationInterface $cancellation = null): bool
    {
        return $this->exporter->forceFlush($cancellation);
    }
}
