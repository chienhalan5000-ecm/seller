<?php

namespace App\Http\Controllers\Admin;

use App\ExampleProducts;
use App\Models\ExampleProduct;
use Inertia\Inertia;
use Inertia\Response;

class ReviewQueueController
{
    public function __invoke(ExampleProducts $products): Response
    {
        return Inertia::render('ReviewQueue', [
            'products' => $products->all()->take(5)->map(
                fn (ExampleProduct $product) => $product->only('id', 'name', 'shop_name', 'submitted_at'),
            ),
        ]);
    }
}
