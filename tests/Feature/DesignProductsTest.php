<?php

namespace Tests\Feature;

use App\DesignProducts;
use Tests\TestCase;

class DesignProductsTest extends TestCase
{
    private const LIST = 'http://seller.ecm.test/thiet-ke/san-pham';

    public function test_the_products_are_always_the_same_and_show_every_case(): void
    {
        $products = app(DesignProducts::class)->all();

        $this->assertEquals($products, (new DesignProducts)->all());
        $this->assertGreaterThanOrEqual(60, $products->count());
        $this->assertEqualsCanonicalizing(
            ['draft', 'waiting', 'on_sale', 'rejected', 'removed'],
            $products->pluck('status')->unique()->values()->all(),
        );
        $this->assertGreaterThan(5, $products->pluck('category_id')->unique()->count());
        $this->assertNotEmpty($products->filter(fn (array $product) => $product['groups'] === []));
        $this->assertGreaterThan(80, $products->max(fn (array $product) => mb_strlen($product['name'])));

        foreach ($products as $product) {
            // Spec 01: a reason belongs to a rejected and to a removed product, and only a draft may be incomplete.
            $this->assertSame(in_array($product['status'], ['rejected', 'removed'], true), $product['reason'] !== null);
            $this->assertTrue($product['status'] === 'draft' || $product['complete']);
            $this->assertFileExists(resource_path("images/{$product['picture']}.svg"));
        }
    }

    public function test_a_product_opens_in_the_form_and_an_unknown_one_does_not(): void
    {
        $product = app(DesignProducts::class)->all()->firstWhere('status', 'rejected');
        $this->assertNotNull($product);

        $sent = $this->get(self::LIST."/them?id={$product['id']}")->assertOk()->viewData('page')['props']['product'];
        $this->assertSame(
            ['id', 'name', 'category_id', 'description', 'attributes', 'groups', 'prices', 'status', 'reason'],
            array_keys($sent),
        );
        $this->assertSame($product['reason'], $sent['reason']);
        $this->get(self::LIST.'/them?id=99999')->assertNotFound();
    }

    /** ECM-50: the preview of the form shows the picture of the chosen category, the one that the list shows. */
    public function test_a_category_has_the_picture_of_its_products(): void
    {
        $categories = $this->get(self::LIST.'/them')->assertOk()->viewData('page')['props']['categories'];
        $pictures = array_column(array_merge(...array_column($categories, 'children')), 'picture', 'id');

        foreach (app(DesignProducts::class)->all() as $product) {
            $this->assertStringContainsString("/{$product['picture']}-", (string) $pictures[$product['category_id']]);
        }
        $this->assertNull($pictures['cap']); // no product of this kind, so no picture
    }

    public function test_a_shop_without_products(): void
    {
        $this->assertCount(0, $this->get(self::LIST.'?shop=moi')->assertOk()->viewData('page')['props']['products']);
    }
}
