<?php

use App\Http\Controllers\Admin\ReviewQueueController;
use Illuminate\Support\Facades\Route;

// The site of the admins, only on ADMIN_HOST. A sample page, replaced in ECM-7.
Route::get('/', ReviewQueueController::class);
