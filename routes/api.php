<?php

use App\Http\Controllers\ReadinessController;
use Illuminate\Support\Facades\Route;

// The web server answers /healthz itself, see Caddyfile.
Route::get('readyz', ReadinessController::class);
