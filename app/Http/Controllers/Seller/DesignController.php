<?php

namespace App\Http\Controllers\Seller;

use App\DesignOrders;
use App\DesignProducts;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Vite;
use Inertia\Inertia;
use Inertia\Response;

/** The design of the product screens, see routes/seller.php. Nothing is stored. */
class DesignController
{
    public function __construct(private readonly DesignProducts $products, private readonly DesignOrders $orders) {}

    public function index(Request $request): Response
    {
        $newShop = $request->query('shop') === 'moi';

        return Inertia::render('ProductList', [
            'products' => $this->products->all()->reject(fn () => $newShop)->map(function (array $product) {
                $prices = array_column($product['prices'], 'price');

                return [
                    'id' => $product['id'],
                    'name' => $product['name'],
                    'picture' => Vite::asset("resources/images/{$product['picture']}.svg"),
                    'price_from' => $prices === [] ? null : min($prices),
                    'price_to' => $prices === [] ? null : max($prices),
                    'currency' => 'VND',
                    'variants' => $product['groups'] === [] ? 0 : count($prices),
                    'status' => $product['status'],
                    'reason' => $product['reason'],
                    'complete' => $product['complete'],
                    'changed_at' => $product['changed_at'],
                ];
            }),
            'shop' => $this->orders->shop($newShop),
        ]);
    }

    public function form(Request $request): Response
    {
        $id = $request->query('id');
        $product = $id === null ? null : ($this->products->all()->firstWhere('id', $id) ?? abort(404));

        return Inertia::render('ProductForm', [
            'categories' => $this->products->categories(),
            'product' => $product === null ? null : Arr::only($product, [
                'id', 'name', 'category_id', 'description', 'attributes', 'groups', 'prices', 'status', 'reason',
            ]),
            'shop' => $this->orders->shop(),
        ]);
    }
}
