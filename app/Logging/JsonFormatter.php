<?php

namespace App\Logging;

use DateTimeZone;
use Monolog\Formatter\NormalizerFormatter;
use Monolog\Level;
use Monolog\LogRecord;
use OpenTelemetry\API\Trace\Span;
use PDOException;
use Throwable;

/**
 * One JSON object per line, with the field names of Go's slog, like the other services. Use it through Laravel:
 * `Log::error('Refund failed', ['order_id' => $id, 'exception' => $e])`.
 */
class JsonFormatter extends NormalizerFormatter
{
    public function format(LogRecord $record): string
    {
        $span = Span::getCurrent()->getContext();
        $exception = $record->context['exception'] ?? null;
        $isException = $exception instanceof Throwable;

        $line = [
            'time' => $record->datetime->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s.v\Z'),
            'level' => match ($record->level) {
                Level::Debug => 'DEBUG',
                Level::Info, Level::Notice => 'INFO',
                Level::Warning => 'WARN',
                default => 'ERROR',
            },
            // The exception handler of Laravel logs the text of the exception, which can hold the values of a query.
            'msg' => $isException && $record->message === $exception->getMessage() ? 'Unexpected error' : $record->message,
            ...(array) $this->normalize(array_diff_key($record->context, ['exception' => 0])),
            'trace_id' => $span->isValid() ? $span->getTraceId() : null,
            'span_id' => $span->isValid() ? $span->getSpanId() : null,
            'error' => $isException ? $this->describe($exception) : null,
        ];

        return $this->toJson(array_filter($line, fn (mixed $value): bool => $value !== null), true)."\n";
    }

    /** @return array<string, mixed> */
    private function describe(Throwable $e): array
    {
        // PostgreSQL and QueryException quote column values in their texts, so only the SQLSTATE is kept.
        $isDatabase = $e instanceof PDOException;

        return array_filter([
            'name' => $e::class,
            'code' => $isDatabase ? $e->getCode() : null,
            'message' => $isDatabase ? null : $e->getMessage(),
            // Without the arguments of the calls, which getTraceAsString() can show.
            'stack' => array_map(
                fn (array $frame): string => ($frame['file'] ?? '[internal]').':'.($frame['line'] ?? 0),
                [['file' => $e->getFile(), 'line' => $e->getLine()], ...array_slice($e->getTrace(), 0, 15)],
            ),
            'previous' => $e->getPrevious() ? $this->describe($e->getPrevious()) : null,
        ], fn (mixed $value): bool => $value !== null);
    }
}
