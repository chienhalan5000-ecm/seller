<?php

namespace App\Http;

use Illuminate\Database\LostConnectionDetector;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;
use OpenTelemetry\API\Trace\Span;
use PDOException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

/** Every error leaves as RFC 9457 `application/problem+json`. */
final class Problem
{
    public static function from(Throwable $e): JsonResponse
    {
        $status = match (true) {
            $e instanceof HttpExceptionInterface => $e->getStatusCode(),
            $e instanceof ValidationException => 422,
            self::isOutage($e) => 503,
            default => 500,
        };
        $trace = Span::getCurrent()->getContext();

        return new JsonResponse(
            array_filter([
                'type' => 'about:blank',
                'title' => Response::$statusTexts[$status] ?? 'Error',
                'status' => $status,
                'detail' => self::detail($e),
                'errors' => $e instanceof ValidationException ? self::fields($e) : null,
                'trace_id' => $trace->isValid() ? $trace->getTraceId() : null,
            ]),
            $status,
            ['Content-Type' => 'application/problem+json'] + ($e instanceof HttpExceptionInterface ? $e->getHeaders() : []),
        );
    }

    /** The database did not answer or takes no work. A missing table or a violated constraint is our mistake, so 500. */
    private static function isOutage(Throwable $e): bool
    {
        return $e instanceof PDOException
            && (preg_match('/^(08|53300|57P0[123])/', (string) $e->getCode()) === 1
                || (new LostConnectionDetector)->causedByLostConnection($e));
    }

    /** Only a text written for the client. With a previous exception it is the text of that one, about our classes. */
    private static function detail(Throwable $e): ?string
    {
        return match (true) {
            $e instanceof ValidationException => 'The request is not valid',
            $e instanceof HttpExceptionInterface && $e->getPrevious() === null => $e->getMessage(),
            default => null,
        };
    }

    /** @return list<string> */
    private static function fields(ValidationException $e): array
    {
        $errors = [];

        foreach ($e->errors() as $field => $messages) {
            foreach ($messages as $message) {
                $errors[] = "{$field}: {$message}";
            }
        }

        return $errors;
    }
}
