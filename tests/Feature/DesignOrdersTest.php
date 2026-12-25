<?php

namespace Tests\Feature;

use App\DesignOrders;
use App\Handover;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class DesignOrdersTest extends TestCase
{
    private const LIST = 'http://seller.ecm.test/thiet-ke/don-hang';

    /** Section 5 of the business document. */
    public function test_the_amounts_of_the_example(): void
    {
        [$a, $b] = (new DesignOrders)->example();

        $this->assertSame(['ECM2612250001-1', 'ECM2612250001-2'], [$a['id'], $b['id']]);
        $this->assertSame([
            'goods' => 500_000, 'voucher' => 50_000, 'shipping' => 30_000, 'to_collect' => 480_000,
            'commission' => 40_000, 'tax' => 7_500, 'expected' => 452_500,
        ], $a['amounts']);
        $this->assertSame([300_000, 30_000, 25_000, 295_000], array_slice(array_values($b['amounts']), 0, 4));
        $this->assertSame(775_000, $a['amounts']['to_collect'] + $b['amounts']['to_collect']);
    }

    public function test_a_voucher_is_split_by_value_and_the_first_lines_get_the_rest(): void
    {
        $this->assertSame([3_334, 3_333, 3_333], DesignOrders::split(10_000, [100_000, 100_000, 100_000]));
        $this->assertSame([30_000, 20_000, 30_000], DesignOrders::split(80_000, [300_000, 200_000, 300_000]));
        $this->assertSame([0], DesignOrders::split(0, [150_000]));
    }

    /** @return array<string, array{string, string, string}> moment of the order, last day for the handover, last day before the order is cancelled */
    public static function deadlines(): array
    {
        return [
            'Monday' => ['2026-12-21 08:00', '2026-12-23', '2026-12-25'],
            'over a weekend' => ['2026-12-24 08:00', '2026-12-28', '2026-12-30'],
            'late in the evening' => ['2026-12-21 23:59', '2026-12-23', '2026-12-25'],
            'on a Saturday' => ['2026-12-19 10:00', '2026-12-22', '2026-12-24'],
            'over New Year' => ['2026-12-30 10:00', '2027-01-04', '2027-01-06'],
        ];
    }

    #[DataProvider('deadlines')]
    public function test_the_deadlines_count_working_days(string $placed, string $deadline, string $cancelled): void
    {
        $handover = new Handover($this->vietnam($placed));

        $this->assertSame("{$deadline} 23:59:59", $handover->deadline->format('Y-m-d H:i:s'));
        $this->assertSame("{$cancelled} 23:59:59", $handover->cancelledAfter->format('Y-m-d H:i:s'));
        // The same moment in another time zone is the same day in Vietnam.
        $this->assertEquals($handover, new Handover($this->vietnam($placed)->utc()));
    }

    public function test_an_order_is_on_time_then_nearly_late_then_late(): void
    {
        $handover = new Handover($this->vietnam('2026-12-22 09:00')); // Tuesday, so until Thursday, or Monday at the latest

        foreach ([
            '2026-12-23 23:59' => 'on_time',
            '2026-12-24 00:00' => 'soon',
            '2026-12-24 23:59' => 'soon',
            '2026-12-25 00:00' => 'late',
            '2026-12-28 23:59' => 'late',
            '2026-12-29 00:00' => 'cancelled',
        ] as $now => $urgency) {
            $this->assertSame($urgency, $handover->urgency($this->vietnam($now)), $now);
        }
    }

    public function test_the_orders_are_always_the_same_and_show_every_case(): void
    {
        $orders = app(DesignOrders::class)->all();

        $this->assertEquals($orders, (new DesignOrders)->all());
        $this->assertSame($orders->count(), $orders->pluck('id')->unique()->count());
        $this->assertEqualsCanonicalizing(
            ['waiting', 'shipping', 'delivered', 'failed', 'cancelled'],
            $orders->pluck('status')->unique()->values()->all(),
        );
        $waiting = $orders->where('status', 'waiting');
        $this->assertEqualsCanonicalizing(['late', 'soon', 'on_time'], $waiting->pluck('urgency')->unique()->values()->all());
        $this->assertGreaterThan(1, $orders->max(fn (array $order) => count($order['lines'])));

        foreach ($orders as $order) {
            ['amounts' => $amounts, 'lines' => $lines] = $order;
            $this->assertSame($amounts['goods'], array_sum(array_map(fn (array $line) => $line['price'] * $line['quantity'], $lines)));
            $this->assertSame($amounts['goods'] - $amounts['voucher'] + $amounts['shipping'], $amounts['to_collect']);
            // Invented numbers must not belong to anybody.
            $this->assertMatchesRegularExpression('/^0900 000 \d{3}$/', $order['receiver']['phone']);
            $this->assertSame($order['status'] === 'waiting', $order['note'] === null);
            $moments = array_column($order['events'], 'at');
            $sorted = $moments;
            sort($sorted);
            $this->assertSame($sorted, $moments);
            $this->assertLessThanOrEqual(DesignOrders::NOW, end($moments));
            foreach ($lines as $line) {
                $this->assertFileExists(resource_path("images/{$line['picture']}.svg"));
            }
        }
    }

    public function test_the_list_has_the_most_urgent_first_and_no_full_phone_number(): void
    {
        $response = $this->get(self::LIST)->assertOk();
        /** @var list<array<string, mixed>> $orders */
        $orders = $response->viewData('page')['props']['orders'];
        $sent = collect($orders);
        $waiting = $sent->where('status', 'waiting');

        $this->assertSame('late', $waiting->firstOrFail()['urgency']);
        $this->assertSame($waiting->sortBy('deadline')->pluck('id')->all(), $waiting->pluck('id')->all());
        $this->assertSame(
            ['late', 'soon', 'on_time'],
            $waiting->pluck('urgency')->unique()->values()->all(),
        );
        $shipping = $sent->where('status', 'shipping')->pluck('changed_at');
        $this->assertSame($shipping->sortDesc()->values()->all(), $shipping->values()->all());

        $example = $sent->firstWhere('id', 'ECM2612250001-1');
        $this->assertNotNull($example);
        $this->assertSame('09xx xxx 123', $example['phone']);
        $this->assertSame([480_000, 1, 3], [$example['to_collect'], $example['more'], $example['pieces']]);
        $page = (string) $response->getContent();
        foreach (app(DesignOrders::class)->all() as $order) {
            $this->assertStringNotContainsString($order['receiver']['phone'], $page);
            $this->assertStringNotContainsString(str_replace(' ', '', $order['receiver']['phone']), $page);
            $this->assertStringNotContainsString($order['receiver']['address'], $page);
        }
    }

    public function test_an_order_shows_its_amounts_and_the_full_phone_number(): void
    {
        $order = $this->get(self::LIST.'/ECM2612250001-1')->assertOk()->viewData('page')['props']['order'];

        $this->assertSame(['name' => 'Trần Minh Anh', 'phone' => '0900 000 123'], array_slice($order['receiver'], 0, 2));
        $this->assertSame([480_000, 452_500, null], [$order['amounts']['to_collect'], $order['amounts']['expected'], $order['freight']]);
        $this->assertCount(2, $order['lines']);

        // Section 4.6: 30.000 there and 15.000 back, of which the shop pays 40.000.
        foreach (app(DesignOrders::class)->all()->where('status', 'failed') as $failed) {
            $shipping = $failed['amounts']['shipping'];
            $this->assertSame($shipping === 25_000 ? 37_500 : 40_000, $failed['freight']);
        }
    }

    public function test_an_order_of_another_shop_does_not_exist(): void
    {
        $this->assertSame('Gốm Mộc Lam', (new DesignOrders)->example()[1]['shop']);

        foreach (['ECM2612250001-2', 'ECM2612250001', 'ECM2612250001-3', 'x'] as $id) {
            $this->get(self::LIST."/{$id}")->assertNotFound()->assertDontSee('Trần Minh Anh');
        }
        $this->assertNull(app(DesignOrders::class)->all()->firstWhere('id', 'ECM2612250001-2'));
    }

    public function test_a_shop_without_orders(): void
    {
        $this->assertCount(0, $this->get(self::LIST.'?shop=moi')->assertOk()->viewData('page')['props']['orders']);
    }

    /** ECM-50: the menu is on every page, so each one gets the same name and number. */
    public function test_every_page_names_the_shop_and_counts_the_orders_that_wait(): void
    {
        $waiting = app(DesignOrders::class)->all()->where('status', 'waiting')->count();
        $this->assertGreaterThan(0, $waiting);
        $products = 'http://seller.ecm.test/thiet-ke/san-pham';

        foreach ([self::LIST, self::LIST.'/ECM2612250001-1', $products, "{$products}/them"] as $url) {
            $shop = $this->get($url)->assertOk()->viewData('page')['props']['shop'];
            $this->assertSame(['name' => 'Nhà May An Nhiên', 'waiting' => $waiting], $shop, $url);
        }
        foreach ([self::LIST, $products] as $url) {
            $this->assertSame(0, $this->get("{$url}?shop=moi")->viewData('page')['props']['shop']['waiting'], $url);
        }
    }

    private function vietnam(string $moment): CarbonImmutable
    {
        return CarbonImmutable::parse($moment, 'Asia/Ho_Chi_Minh');
    }
}
