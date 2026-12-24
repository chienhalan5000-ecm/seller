<?php

use App\Http\Controllers\DevPingController;
use Illuminate\Support\Facades\Route;

// The sample trace of step C: request, row, event. Exists only with APP_ENV=dev and is removed in ECM-7.
Route::post('ping', DevPingController::class);
