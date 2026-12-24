<?php

namespace App\Http\Controllers\Seller;

use App\ExampleProducts;
use App\Models\ExampleProduct;
use Inertia\Inertia;
use Inertia\Response;

class ProductController
{
    public function __construct(private readonly ExampleProducts $products) {}

    public function index(): Response
    {
        return Inertia::render('Products', [
            'products' => $this->products->all()->map(
                fn (ExampleProduct $product) => $product->only('id', 'name', 'price', 'currency', 'stock', 'status'),
            ),
        ]);
    }

    public function show(string $id): Response
    {
        $product = $this->products->all()->firstWhere('id', $id) ?? abort(404);

        return Inertia::render('ProductDetail', [
            'product' => $product->only('id', 'name', 'price', 'currency', 'stock', 'status', 'description'),
        ]);
    }
}
