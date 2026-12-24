<?php

namespace App;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use LogicException;
use OpenTelemetry\API\Trace\Propagation\TraceContextPropagator;

/** Events for other services. The relay sends them to Kafka after the commit. */
final class Outbox
{
    /**
     * Call it in the transaction that changed the aggregate, and after that change: the row lock is what makes the
     * order of the events equal to the order of the versions. Take the id from the stored row, not from the request.
     *
     * @param  array<string, mixed>  $payload
     */
    public static function add(string $type, string $aggregateId, int $version, array $payload): void
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('An event must be stored in the transaction of its change');
        }

        $trace = [];
        TraceContextPropagator::getInstance()->inject($trace);

        // The app role may insert these six columns and read nothing back, so `insertGetId` and `returning` fail here.
        DB::table('outbox')->insert([
            'event_id' => Str::uuid7(),
            'type' => $type,
            'aggregate_id' => $aggregateId,
            'version' => $version,
            'payload' => json_encode($payload, JSON_THROW_ON_ERROR),
            'traceparent' => $trace['traceparent'] ?? null,
        ]);
    }
}
