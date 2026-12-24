<?php

use App\Http\Controllers\Seller\ProductController;
use Illuminate\Support\Facades\Route;

// The site of the sellers, only on SELLER_HOST. Sample pages, replaced in ECM-6.
Route::get('/', [ProductController::class, 'index']);
Route::get('san-pham/{id}', [ProductController::class, 'show']);
