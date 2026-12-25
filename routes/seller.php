<?php

use App\Http\Controllers\Seller\DesignController;
use App\Http\Controllers\Seller\DesignOrderController;
use App\Http\Controllers\Seller\ProductController;
use Illuminate\Support\Facades\Route;

// The site of the sellers, only on SELLER_HOST. Sample pages, replaced in ECM-6.
Route::get('/', [ProductController::class, 'index']);
Route::get('san-pham/{id}', [ProductController::class, 'show']);

// The design of the product screens with invented data (ECM-36), for review. ECM-7 replaces them with the real pages.
if (app()->environment('dev')) {
    Route::get('thiet-ke/san-pham', [DesignController::class, 'index']);
    Route::get('thiet-ke/san-pham/them', [DesignController::class, 'form']);
    // The orders of ECM-37.
    Route::get('thiet-ke/don-hang', [DesignOrderController::class, 'index']);
    Route::get('thiet-ke/don-hang/{id}', [DesignOrderController::class, 'show']);
}
