<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use OpenTelemetry\API\Trace\Propagation\TraceContextPropagator;
use OpenTelemetry\API\Trace\SpanKind;
use OpenTelemetry\API\Trace\StatusCode;
use OpenTelemetry\SDK\Trace\TracerProviderInterface;
use Symfony\Component\HttpFoundation\Response;

/**
 * One server span per request, a child of the `traceparent` header when there is one. It holds no address, user agent,
 * path or query: they can be personal data, and the collector would remove them.
 */
class TraceRequest
{
    public function __construct(private readonly TracerProviderInterface $tracing) {}

    /** @param  Closure(Request): Response  $next */
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->is('readyz')) {
            return $next($request);
        }

        $method = in_array($request->method(), ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], true)
            ? $request->method()
            : '_OTHER';
        $span = $this->tracing->getTracer('seller')
            ->spanBuilder($method)
            ->setSpanKind(SpanKind::KIND_SERVER)
            ->setParent(TraceContextPropagator::getInstance()->extract(['traceparent' => $request->header('traceparent', '')]))
            ->setAttribute('http.request.method', $method)
            ->startSpan();
        $scope = $span->activate();

        try {
            $response = $next($request); // an exception is already a response here

            if ($route = $request->route()) {
                $path = '/'.ltrim($route->uri(), '/');
                $span->updateName("{$method} {$path}")->setAttribute('http.route', $path);
            }
            $span->setAttribute('http.response.status_code', $response->getStatusCode());
            if ($response->isServerError()) {
                $span->setStatus(StatusCode::STATUS_ERROR);
            }
        } finally {
            $scope->detach();
            $span->end();
        }

        return $response;
    }

    /** Runs after the client has the answer. */
    public function terminate(): void
    {
        $this->tracing->forceFlush();
    }
}
