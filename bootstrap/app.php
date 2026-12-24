<?php

use App\Http\Middleware\RefuseBrokenJson;
use App\Http\Middleware\TraceRequest;
use App\Http\Problem;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        apiPrefix: '',
        then: function (Application $app): void {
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
        $exceptions->render(fn (Throwable $e) => Problem::from($e));
    })->create();
