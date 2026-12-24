<?php

namespace App;

use App\Models\ExampleProduct;
use Illuminate\Support\Collection;

/** Invented products for the sample pages. ECM-6 and ECM-7 replace the pages and remove this. */
class ExampleProducts
{
    /** @return Collection<int, ExampleProduct> */
    public function all(): Collection
    {
        return collect(range(1, 8))->map(fn (int $n) => (new ExampleProduct)->forceFill([
            'id' => $n,
            'name' => "Sản phẩm mẫu {$n}",
            'description' => "Mô tả của sản phẩm mẫu {$n}.",
            'price' => $n * 45_000,
            'currency' => 'VND',
            'stock' => $n % 4 * 12,
            'status' => $n % 4 === 0 ? 'sold_out' : 'on_sale',
            'shop_name' => 'Shop mẫu '.($n % 3 + 1),
            'submitted_at' => sprintf('2026-12-%02dT02:30:00Z', $n),
        ]));
    }
}
