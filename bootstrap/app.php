<?php

use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\RefuseBrokenJson;
use App\Http\Middleware\TraceRequest;
use App\Http\Problem;
use App\Http\Site;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        apiPrefix: '',
        then: function (Application $app): void {
            foreach (Site::cases() as $site) {
                // Not the group `web`: it starts a session and needs APP_KEY. ECM-6 decides about both.
                Route::domain($site->host())
                    ->middleware(HandleInertiaRequests::class)
                    ->group(__DIR__."/../routes/{$site->value}.php");
            }
            if ($app->environment('dev')) {
                Route::middleware('api')->prefix('dev')->group(__DIR__.'/../routes/dev.php');
            }
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(TraceRequest::class);
        $middleware->append(RefuseBrokenJson::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (Throwable $e, Request $request) {
            $problem = Problem::from($e);
            $site = Site::of($request);

            // Browsers name text/html when they open a page, and Inertia does in every visit. `*/*` is a program.
            return $site && in_array('text/html', $request->getAcceptableContentTypes(), true)
                ? response()->view('error', ['problem' => $problem->getData(true), 'site' => $site], $problem->getStatusCode())
                    ->withHeaders($problem->headers->allPreserveCaseWithoutCookies())
                    ->header('Content-Type', 'text/html; charset=utf-8')
                : $problem;
        });
    })->create();
