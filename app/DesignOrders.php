<?php

namespace App;

use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Random\Engine\Mt19937;
use Random\Randomizer;

/**
 * Invented orders for the design of ECM-44 and ECM-45, the same in every request because of the fixed seed and the fixed
 * clock. The first one is the example of section 5 of the business rules. Removed together with DesignOrderController.
 *
 * @phpstan-import-type Product from DesignProducts
 *
 * @phpstan-type Line array{name: string, variant: string, picture: string, price: int, quantity: int}
 * @phpstan-type Order array{id: string, shop: string, status: string, urgency: ?string, deadline: ?string,
 *     cancelled_after: ?string, receiver: array{name: string, phone: string, address: string}, lines: non-empty-list<Line>,
 *     amounts: array{goods: int, voucher: int, shipping: int, to_collect: int, commission: int, tax: int, expected: int},
 *     freight: ?int, note: ?string, events: non-empty-list<array{at: string, text: string}>, changed_at: string}
 */
class DesignOrders
{
    /** The clock of the design, 15:00 in Vietnam. With the real one every order would be late after a few days. */
    public const NOW = '2026-12-25T08:00:00Z';

    private const SHOP = 'Nhà May An Nhiên';

    /** The day in December 2026 on which each order was placed. */
    private const PLACED = [
        'waiting' => [21, 22, 23, 23, 23, 24, 24, 24, 25],
        'shipping' => [20, 21, 21, 22, 22, 23, 23],
        'delivered' => [7, 8, 9, 10, 11, 12, 14, 14, 15, 16, 17, 18],
        'failed' => [9, 11, 13, 15],
        'cancelled' => [11, 14, 16, 19, 20],
    ];

    private const FAMILY_NAMES = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'];

    private const GIVEN_NAMES = [
        'Thu Hà', 'Quốc Bảo', 'Ngọc Lan', 'Đức Huy', 'Phương Thảo', 'Gia Hân', 'Minh Khôi', 'Thị Kim Ngân', 'Hữu Phước',
        'Thanh Trúc', 'Nhật Nam', 'Bảo Châu', 'Hoàng Yến', 'Tuấn Kiệt',
    ];

    /** Wards of the division of July 2025, which has no districts. The streets are invented. */
    private const WARDS = [
        'Phường Hoàn Kiếm, Hà Nội', 'Phường Cửa Nam, Hà Nội', 'Phường Hồng Bàng, Hải Phòng', 'Phường Thuận Hoá, Huế',
        'Phường Hải Châu, Đà Nẵng', 'Phường Hoà Cường, Đà Nẵng', 'Phường Nha Trang, Khánh Hoà', 'Phường Bến Thành, TP. Hồ Chí Minh',
        'Phường Tân Định, TP. Hồ Chí Minh', 'Phường Ninh Kiều, Cần Thơ',
    ];

    private const STREETS = ['Hoa Sen', 'Hoa Nhài', 'Hoa Cúc', 'Hoa Ban', 'Hoa Phượng', 'Hoa Gạo'];

    /** @return Collection<int, Order> of this shop: the most urgent first, and those that need nothing by their last change */
    public function all(): Collection
    {
        $random = new Randomizer(new Mt19937(37));
        /** @var non-empty-list<Product> $goods */
        $goods = (new DesignProducts)->all()
            ->where('status', 'on_sale')
            ->whereIn('picture', ['ao-thun', 'so-mi', 'vay', 'quan'])
            ->values()->all();
        $orders = $this->example();
        foreach (self::PLACED as $status => $days) {
            foreach ($days as $i => $day) {
                $orders[] = $this->order($random, $goods, $status, $i, $day, count($orders));
            }
        }

        [$waiting, $rest] = collect($orders)->where('shop', self::SHOP)->partition(fn (array $order) => $order['status'] === 'waiting');

        return $waiting->sortBy(['deadline', 'changed_at'])->concat($rest->sortByDesc('changed_at'))->values();
    }

    /** @return array{name: string, waiting: int} what the menu of every page shows; a new shop has no orders */
    public function shop(bool $new = false): array
    {
        return ['name' => self::SHOP, 'waiting' => $new ? 0 : $this->all()->where('status', 'waiting')->count()];
    }

    /** @return list<Order> the two parcels of one order, the second one from another shop */
    public function example(): array
    {
        $a = [
            ['name' => 'Áo thun cổ tròn', 'variant' => 'Trắng, M', 'picture' => 'ao-thun', 'price' => 150_000, 'quantity' => 2],
            ['name' => 'Quần vải ống đứng', 'variant' => 'Đen, L', 'picture' => 'quan', 'price' => 200_000, 'quantity' => 1],
        ];
        $b = [['name' => 'Bình gốm men lam', 'variant' => '', 'picture' => 'binh', 'price' => 300_000, 'quantity' => 1]];
        $vouchers = self::split(80_000, array_map(self::value(...), [...$a, ...$b]));
        $receiver = ['name' => 'Trần Minh Anh', 'phone' => '0900 000 123', 'address' => 'Số 12, ngõ 34 phố Hoa Sen, Phường Cầu Giấy, Hà Nội'];
        $placed = $this->at(25, 9, 12);
        $events = [$this->event($placed, 'Người mua đặt hàng')];

        return [
            $this->parcel('ECM2612250001-1', self::SHOP, 'waiting', $placed, $receiver, $a, $vouchers[0] + $vouchers[1], 30_000, null, $events),
            $this->parcel('ECM2612250001-2', 'Gốm Mộc Lam', 'waiting', $placed, $receiver, $b, $vouchers[2], 25_000, null, $events),
        ];
    }

    /**
     * A voucher of the platform over the lines of an order, by their value. What is left after rounding goes to the first
     * lines (business rules, section 4.5).
     *
     * @param  non-empty-list<int>  $values
     * @return non-empty-list<int>
     */
    public static function split(int $voucher, array $values): array
    {
        $shares = array_map(fn (int $value) => intdiv($voucher * $value, array_sum($values)), $values);
        $left = $voucher - array_sum($shares);

        return array_map(fn (int $share, int $i) => $share + ($i < $left ? 1 : 0), $shares, array_keys($shares));
    }

    /** @param  Line  $line */
    private static function value(array $line): int
    {
        return $line['price'] * $line['quantity'];
    }

    /**
     * @param  non-empty-list<Product>  $goods
     * @return Order
     */
    private function order(Randomizer $random, array $goods, string $status, int $i, int $day, int $n): array
    {
        $placed = $this->at($day, $random->getInt(7, 14), $random->getInt(0, 59));
        $lines = [];
        foreach ($random->pickArrayKeys($goods, $random->getInt(1, 10) > 6 ? $random->getInt(2, 3) : 1) as $key) {
            $lines[] = $this->line($random, $goods[$key]);
        }
        $value = array_sum(array_map(self::value(...), $lines));
        // Every second order has a voucher of a tenth, in whole thousands.
        $voucher = $n % 2 === 0 ? intdiv($value, 10_000) * 1_000 : 0;
        [$note, $events] = $this->history($status, $i, $placed);

        return $this->parcel(
            sprintf('ECM2612%02d%04d-1', $day, 100 + $n * 41 + $random->getInt(0, 40)),
            self::SHOP,
            $status,
            $placed,
            [
                'name' => $this->one($random, self::FAMILY_NAMES).' '.$this->one($random, self::GIVEN_NAMES),
                'phone' => sprintf('0900 000 %03d', $random->getInt(130, 999)),
                'address' => sprintf('Số %d đường %s, %s', $random->getInt(2, 280), $this->one($random, self::STREETS), $this->one($random, self::WARDS)),
            ],
            $lines,
            $voucher,
            $this->one($random, [25_000, 30_000, 35_000]),
            $note,
            $events,
        );
    }

    /**
     * @param  array{name: string, phone: string, address: string}  $receiver
     * @param  non-empty-list<Line>  $lines
     * @param  non-empty-list<array{at: string, text: string}>  $events
     * @return Order
     */
    private function parcel(
        string $id, string $shop, string $status, CarbonImmutable $placed, array $receiver, array $lines, int $voucher,
        int $shipping, ?string $note, array $events,
    ): array {
        $goods = array_sum(array_map(self::value(...), $lines));
        // Both are taken from the price before the voucher of the platform. The tax is an assumption of the business rules.
        $commission = intdiv($goods * 8, 100);
        $tax = intdiv($goods * 15, 1000);
        $handover = $status === 'waiting' ? new Handover($placed) : null;

        return [
            'id' => $id,
            'shop' => $shop,
            'status' => $status,
            'urgency' => $handover?->urgency(CarbonImmutable::parse(self::NOW)),
            'deadline' => $handover?->deadline->toIso8601ZuluString(),
            'cancelled_after' => $handover?->cancelledAfter->toIso8601ZuluString(),
            'receiver' => $receiver,
            'lines' => $lines,
            'amounts' => [
                'goods' => $goods,
                'voucher' => $voucher,
                'shipping' => $shipping,
                'to_collect' => $goods - $voucher + $shipping,
                'commission' => $commission,
                'tax' => $tax,
                'expected' => $goods - $commission - $tax,
            ],
            // There and half of it back, of which the shop pays at most 40.000 (business rules, section 4.6).
            'freight' => $status === 'failed' ? min(40_000, $shipping + intdiv($shipping, 2)) : null,
            'note' => $note,
            'events' => $events,
            'changed_at' => end($events)['at'],
        ];
    }

    /** @return array{?string, non-empty-list<array{at: string, text: string}>} what the card says, and what happened until now */
    private function history(string $status, int $i, CarbonImmutable $placed): array
    {
        $events = [$this->event($placed, 'Người mua đặt hàng')];
        if ($status === 'waiting') {
            return [null, $events];
        }
        if ($status === 'cancelled') {
            [$by, $text, $at] = [
                ['Người mua huỷ: Đặt nhầm cỡ.', 'Người mua huỷ đơn', $placed->addHours(3)],
                ['Tự huỷ vì quá 4 ngày làm việc chưa giao cho hãng.', 'Đơn tự huỷ', (new Handover($placed))->cancelledAfter->addSecond()],
                ['Shop huỷ: Hết hàng.', 'Shop huỷ đơn', $placed->addHours(5)],
                ['Người mua huỷ: Muốn đổi địa chỉ nhận.', 'Người mua huỷ đơn', $placed->addHour()],
                ['Shop huỷ: Không liên lạc được với người mua.', 'Shop huỷ đơn', $placed->addDay()],
            ][$i];

            return [$by, [...$events, $this->event($at, $text)]];
        }

        $handed = $placed->addDay()->addMinutes(40);
        $events[] = $this->event($handed, 'Đã giao cho hãng');
        $day = fn (int $days) => $handed->addDays($days)->addMinutes(25 * $days);
        if ($status === 'shipping') {
            if ($i > 2) {
                return ['Hãng đang giao.', $events];
            }

            return ['Phát lần 1 chưa được, hãng sẽ phát lại.', [...$events, $this->event($day(1), 'Phát lần 1: người nhận hẹn ngày khác')]];
        }
        if ($status === 'delivered') {
            return ['Tiền thu hộ đang chờ đối soát với hãng.', [...$events, $this->event($day(2), 'Hãng giao xong cho người nhận')]];
        }
        if ($i % 2 === 1) {
            return ['Người nhận từ chối nhận hàng. Kiện đang về shop.', [
                ...$events,
                $this->event($day(1), 'Phát lần 1: người nhận từ chối nhận hàng'),
                $this->event($day(2), 'Hãng chuyển hoàn về shop'),
            ]];
        }

        return ['Không gặp người nhận sau 3 lần phát. Kiện đang về shop.', [
            ...$events,
            $this->event($day(1), 'Phát lần 1: người nhận không nghe máy'),
            $this->event($day(2), 'Phát lần 2: người nhận không nghe máy'),
            $this->event($day(3), 'Phát lần 3: người nhận không nghe máy'),
            $this->event($day(4), 'Hãng chuyển hoàn về shop'),
        ]];
    }

    /**
     * @param  Product  $product
     * @return Line
     */
    private function line(Randomizer $random, array $product): array
    {
        /** @var non-empty-list<array{values: list<string>, price: int}> $prices a product on sale has them */
        $prices = $product['prices'];
        $chosen = $this->one($random, $prices);

        return [
            'name' => $product['name'],
            // A number alone says little, so a product with one group also names it.
            'variant' => (count($product['groups']) === 1 ? $product['groups'][0]['name'].' ' : '').implode(', ', $chosen['values']),
            'picture' => $product['picture'],
            'price' => $chosen['price'],
            'quantity' => $random->getInt(1, 5) > 3 ? 2 : 1,
        ];
    }

    private function at(int $day, int $hour, int $minute): CarbonImmutable
    {
        return CarbonImmutable::create(2026, 12, $day, $hour, $minute, 0, 'Asia/Ho_Chi_Minh') ?? throw new \LogicException('No such day');
    }

    /** @return array{at: string, text: string} */
    private function event(CarbonImmutable $at, string $text): array
    {
        return ['at' => $at->toIso8601ZuluString(), 'text' => $text];
    }

    /**
     * @template T
     *
     * @param  non-empty-list<T>  $values
     * @return T
     */
    private function one(Randomizer $random, array $values): mixed
    {
        return $values[$random->getInt(0, count($values) - 1)];
    }
}
