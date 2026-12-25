<?php

namespace App\Http\Controllers\Seller;

use App\DesignOrders;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Vite;
use Inertia\Inertia;
use Inertia\Response;

/** The design of the order screens, see routes/seller.php. Nothing is stored. */
class DesignOrderController
{
    public function __construct(private readonly DesignOrders $orders) {}

    public function index(Request $request): Response
    {
        $newShop = $request->query('shop') === 'moi';

        return Inertia::render('OrderList', [
            'orders' => $this->orders->all()->reject(fn () => $newShop)->map(fn (array $order) => [
                ...Arr::only($order, ['id', 'status', 'urgency', 'deadline', 'cancelled_after', 'note', 'changed_at']),
                'receiver' => $order['receiver']['name'],
                // Complete only inside the order.
                'phone' => substr($order['receiver']['phone'], 0, 2).'xx xxx '.substr($order['receiver']['phone'], -3),
                'item' => [
                    ...Arr::only($order['lines'][0], ['name', 'variant', 'quantity']),
                    'picture' => self::picture($order['lines'][0]['picture']),
                ],
                'more' => count($order['lines']) - 1,
                'pieces' => array_sum(array_column($order['lines'], 'quantity')),
                'to_collect' => $order['amounts']['to_collect'],
                'currency' => 'VND',
            ]),
            'now' => DesignOrders::NOW,
        ]);
    }

    private static function picture(string $name): string
    {
        return Vite::asset("resources/images/{$name}.svg");
    }
}
