<?php

namespace App;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Vite;
use Random\Engine\Mt19937;
use Random\Randomizer;

/**
 * Invented categories and products for the design of ECM-36, the same in every request because of the fixed seed.
 * Removed together with DesignController.
 *
 * @phpstan-type Product array{id: int, name: string, category_id: string, picture: string, description: string,
 *     attributes: array<string, string>, groups: list<array{name: string, values: list<string>}>,
 *     prices: list<array{values: list<string>, price: int}>, status: string, reason: ?string, complete: bool,
 *     changed_at: string}
 */
class DesignProducts
{
    /** How many products each state has. */
    private const STATES = ['draft' => 7, 'waiting' => 9, 'on_sale' => 34, 'rejected' => 8, 'removed' => 6];

    private const REASONS = [
        'rejected' => [
            'Thuộc tính Thương hiệu chưa đúng với giấy tờ của shop.',
            'Mô tả chưa nêu chất liệu và cách bảo quản.',
            'Chọn sai ngành hàng. Hãy chọn ngành đúng với công dụng chính của sản phẩm.',
            'Mô tả có nhắc tới một sàn bán hàng khác. Hãy bỏ phần này rồi gửi lại.',
        ],
        'removed' => [
            'Sản phẩm bị báo cáo là hàng giả và shop chưa gửi giấy tờ chứng minh nguồn gốc.',
            'Nội dung mô tả có số điện thoại và đường dẫn ra ngoài sàn.',
        ],
    ];

    /** Attributes by category: id, name, required, options. */
    private const ATTRIBUTES = [
        'fashion' => [
            ['brand', 'Thương hiệu', true, ['Không thương hiệu', 'Lá Sen', 'Mộc Nhiên', 'Phố Hội']],
            ['material', 'Chất liệu', true, ['Cotton', 'Lụa', 'Linen', 'Jean', 'Kaki', 'Nỉ', 'Polyester', 'Da tổng hợp', 'Vải dù']],
            ['origin', 'Xuất xứ', false, ['Việt Nam', 'Hàn Quốc', 'Thái Lan', 'Trung Quốc']],
            ['season', 'Mùa', false, ['Quanh năm', 'Hè', 'Thu đông']],
        ],
        'home' => [
            ['brand', 'Thương hiệu', true, ['Không thương hiệu', 'Bếp Nhà', 'An Gia', 'Sao Mai']],
            ['material', 'Chất liệu', true, ['Inox 304', 'Nhôm phủ chống dính', 'Thuỷ tinh', 'Nhựa PP', 'Gỗ']],
            ['origin', 'Xuất xứ', true, ['Việt Nam', 'Nhật Bản', 'Thái Lan', 'Trung Quốc']],
        ],
        'tech' => [
            ['brand', 'Thương hiệu', true, ['Không thương hiệu', 'Sóng Âm', 'Volta', 'Kết Nối']],
            ['warranty', 'Bảo hành', true, ['Không bảo hành', '6 tháng', '12 tháng', '24 tháng']],
            ['origin', 'Xuất xứ', false, ['Việt Nam', 'Hàn Quốc', 'Trung Quốc']],
        ],
        'beauty' => [
            ['brand', 'Thương hiệu', true, ['Thảo Mộc', 'Hoa Nhài', 'Mây']],
            ['expiry', 'Hạn sử dụng', true, ['12 tháng', '24 tháng', '36 tháng']],
            ['origin', 'Xuất xứ', true, ['Việt Nam', 'Hàn Quốc', 'Nhật Bản', 'Pháp']],
        ],
        'food' => [
            ['brand', 'Thương hiệu', true, ['Cao Nguyên', 'Đồi Chè', 'Vườn Nhà']],
            ['expiry', 'Hạn sử dụng', true, ['3 tháng', '6 tháng', '12 tháng']],
            ['storage', 'Cách bảo quản', false, ['Nơi khô ráo', 'Ngăn mát tủ lạnh']],
        ],
    ];

    /** Two levels: id, name, attributes, children. */
    private const CATEGORIES = [
        ['nu', 'Thời trang nữ', 'fashion', ['ao-nu' => 'Áo thun nữ', 'vay' => 'Váy và đầm', 'khoac-nu' => 'Áo khoác nữ', 'quan-nu' => 'Quần nữ', 'do-ngu' => 'Đồ ngủ']],
        ['nam', 'Thời trang nam', 'fashion', ['so-mi' => 'Áo sơ mi nam', 'polo' => 'Áo polo nam', 'quan-nam' => 'Quần jean nam', 'khoac-nam' => 'Áo khoác nam']],
        ['giay-tui', 'Giày dép và túi', 'fashion', ['giay' => 'Giày thể thao', 'dep' => 'Dép và sandal', 'tui' => 'Túi đeo chéo', 'balo' => 'Balo']],
        ['bep', 'Nhà bếp và gia dụng', 'home', ['noi' => 'Nồi và chảo', 'binh' => 'Bình giữ nhiệt', 'hop' => 'Hộp đựng thực phẩm', 'dao' => 'Dao và thớt']],
        ['dien-thoai', 'Điện thoại và phụ kiện', 'tech', ['tai-nghe' => 'Tai nghe', 'sac' => 'Sạc và pin dự phòng', 'op' => 'Ốp lưng', 'cap' => 'Cáp']],
        ['lam-dep', 'Sức khoẻ và làm đẹp', 'beauty', ['son' => 'Son môi', 'da' => 'Chăm sóc da', 'toc' => 'Chăm sóc tóc']],
        ['thuc-pham', 'Thực phẩm và đồ uống', 'food', ['ca-phe' => 'Cà phê', 'tra' => 'Trà', 'hat' => 'Hạt dinh dưỡng', 'banh' => 'Bánh kẹo']],
        ['me-be', 'Mẹ và bé', 'fashion', ['do-choi' => 'Đồ chơi', 'ao-be' => 'Quần áo bé']],
    ];

    private const COLOURS = ['Màu sắc', ['Đen', 'Trắng', 'Hồng sen', 'Xanh rêu', 'Kem', 'Xanh navy']];

    /** What a product is made of: category, picture, kinds, details, lowest and highest price in thousands, groups. */
    private const KINDS = [
        ['ao-nu', 'ao-thun', ['Áo thun nữ cổ tròn', 'Áo thun nữ form rộng'], ['vải cotton hai chiều', 'in hình hoa sen', 'thấm hút mồ hôi', 'không bai sau nhiều lần giặt'], 89, 199, [self::COLOURS, ['Kích cỡ', ['S', 'M', 'L', 'XL']]]],
        ['vay', 'vay', ['Đầm suông công sở', 'Chân váy chữ A'], ['vải lụa mềm', 'có lớp lót', 'dáng dài qua gối', 'phối nơ ở eo'], 189, 459, [self::COLOURS, ['Kích cỡ', ['S', 'M', 'L']]]],
        ['so-mi', 'so-mi', ['Áo sơ mi nam tay dài', 'Áo sơ mi nam cổ trụ'], ['vải linen mát', 'chống nhăn', 'dáng vừa', 'cúc gỗ dừa'], 159, 359, [self::COLOURS, ['Kích cỡ', ['M', 'L', 'XL', 'XXL']]]],
        ['quan-nam', 'quan', ['Quần jean nam ống đứng', 'Quần kaki nam'], ['co giãn nhẹ', 'có túi hộp', 'giặt không phai màu'], 229, 499, [['Kích cỡ', ['29', '30', '31', '32', '33', '34']]]],
        ['giay', 'giay', ['Giày chạy bộ đế êm', 'Giày vải cổ thấp'], ['thoáng khí', 'đế cao su chống trượt', 'nhẹ 220 gram', 'phù hợp đi bộ đường dài'], 259, 799, [self::COLOURS, ['Kích cỡ', ['38', '39', '40', '41', '42']]]],
        ['tui', 'tui', ['Túi đeo chéo mini', 'Túi tote vải bố'], ['khoá kéo chắc chắn', 'chống thấm nước', 'có ngăn đựng điện thoại', 'dây đeo tháo rời được'], 99, 349, [self::COLOURS]],
        ['noi', 'noi', ['Nồi inox ba lớp', 'Chảo chống dính sâu lòng'], ['dùng được bếp từ', 'nắp kính cường lực', 'tay cầm cách nhiệt'], 199, 890, [['Đường kính', ['18 cm', '20 cm', '24 cm', '28 cm']]]],
        ['binh', 'binh', ['Bình giữ nhiệt inox 304', 'Ly giữ nhiệt có ống hút'], ['giữ lạnh 24 giờ', 'nắp chống rò nước', 'kèm túi vải và cọ rửa'], 119, 389, [self::COLOURS, ['Dung tích', ['500 ml', '750 ml', '1 lít']]]],
        ['tai-nghe', 'tai-nghe', ['Tai nghe không dây', 'Tai nghe chụp tai'], ['chống ồn chủ động', 'pin 30 giờ', 'có micro đàm thoại', 'sạc nhanh qua cổng USB-C'], 249, 1290, [self::COLOURS]],
        ['sac', 'sac', ['Pin dự phòng 20.000 mAh', 'Củ sạc nhanh 65 W'], ['ba cổng sạc cùng lúc', 'vỏ nhôm tản nhiệt', 'có màn hình báo pin'], 189, 690, []],
        ['son', 'son', ['Son lì mềm môi', 'Son dưỡng có màu'], ['chiết xuất hoa sen', 'không chì', 'giữ màu 8 giờ'], 89, 279, [['Màu son', ['Đỏ gạch', 'Hồng đất', 'Cam cháy', 'Đỏ rượu', 'Hồng sen']]]],
        ['da', 'kem', ['Kem dưỡng ẩm ban đêm', 'Kem chống nắng SPF 50'], ['cho da nhạy cảm', 'không cồn và hương liệu', 'chiết xuất rau má'], 129, 420, [['Dung tích', ['30 ml', '50 ml']]]],
        ['ca-phe', 'ca-phe', ['Cà phê rang mộc Buôn Ma Thuột', 'Cà phê phin truyền thống'], ['hạt robusta và arabica', 'rang trong tuần', 'túi có van một chiều'], 79, 260, [['Khối lượng', ['250 g', '500 g', '1 kg']], ['Độ xay', ['Nguyên hạt', 'Pha phin', 'Pha máy']]]],
        ['do-choi', 'do-choi', ['Gấu bông ôm ngủ', 'Bộ xếp hình gỗ 100 miếng'], ['an toàn cho bé từ 3 tuổi', 'giặt máy được', 'hộp quà kèm thiệp'], 99, 399, []],
    ];

    /**
     * The list that the form gets: every array holds objects, because a test compares the fields by name.
     *
     * @return array<int, array<string, mixed>>
     */
    public function categories(): array
    {
        $pictures = array_column(self::KINDS, 1, 0);

        return array_map(fn (array $category) => [
            'id' => $category[0],
            'name' => $category[1],
            'attributes' => array_map(fn (array $attribute) => [
                'id' => $attribute[0],
                'name' => $attribute[1],
                'required' => $attribute[2],
                'options' => array_map(fn (string $name) => ['name' => $name], $attribute[3]),
            ], self::ATTRIBUTES[$category[2]]),
            'children' => array_map(
                fn (string $id, string $name) => [
                    'id' => $id,
                    'name' => $name,
                    // The one its products have, for the preview. Not every category has a product.
                    'picture' => isset($pictures[$id]) ? Vite::asset("resources/images/{$pictures[$id]}.svg") : null,
                ],
                array_keys($category[3]),
                array_values($category[3]),
            ),
        ], self::CATEGORIES);
    }

    /** @return Collection<int, Product> the last changed first */
    public function all(): Collection
    {
        $random = new Randomizer(new Mt19937(36));
        $products = [];
        foreach (self::STATES as $state => $count) {
            for ($i = 0; $i < $count; $i++) {
                $products[] = $this->product($random, count($products), $state, $i);
            }
        }

        return collect($products)->sortByDesc('changed_at')->values();
    }

    /** @return Product */
    private function product(Randomizer $random, int $n, string $state, int $i): array
    {
        [$category, $picture, $kinds, $details, $lowest, $highest, $choices] = self::KINDS[$n % count(self::KINDS)];
        $groups = array_map(fn (array $choice) => [
            'name' => $choice[0],
            'values' => $this->some($random, $choice[1], $random->getInt(2, min(4, count($choice[1])))),
        ], $choices);

        $base = $random->getInt($lowest, $highest);
        $last = $groups === [] ? [] : end($groups)['values'];
        $prices = array_map(fn (array $values) => [
            'values' => $values,
            // The last group makes the price: a larger size costs more.
            'price' => ($base + (int) array_search(end($values), $last, true) * (int) max(5, $base / 20)) * 1000,
        ], array_reduce(
            $groups,
            fn (array $rows, array $group) => array_merge(...array_map(
                fn (array $row) => array_map(fn (string $value) => [...$row, $value], $group['values']),
                $rows,
            )),
            [[]],
        ));

        $product = [
            'id' => 1000 + $n,
            'name' => $kinds[$random->getInt(0, count($kinds) - 1)].' '
                .implode(', ', $this->some($random, $details, $random->getInt(1, count($details)))),
            'category_id' => $category,
            'picture' => $picture,
            'description' => "Hàng có sẵn tại shop, đóng gói trong ngày.\n\nĐổi trả trong 7 ngày nếu sản phẩm lỗi do nhà sản xuất. "
                .'Màu sắc bên ngoài có thể khác ảnh một chút do ánh sáng.',
            'attributes' => $this->attributes($random, $category),
            'groups' => $groups,
            'prices' => $prices,
            'status' => $state,
            'reason' => isset(self::REASONS[$state]) ? self::REASONS[$state][$i % count(self::REASONS[$state])] : null,
            'complete' => true,
            'changed_at' => sprintf('2026-12-%02dT%02d:%02d:00Z', $random->getInt(1, 23), $random->getInt(1, 14), $random->getInt(0, 59)),
        ];

        // Drafts that a seller left in the middle: only a name, and one without prices.
        return match (true) {
            $state === 'draft' && $i === 1 => ['name' => '', 'description' => '', 'attributes' => [], 'groups' => [], 'prices' => [], 'complete' => false] + $product,
            $state === 'draft' && $i === 4 => ['prices' => [], 'complete' => false] + $product,
            default => $product,
        };
    }

    /** @return array<string, string> */
    private function attributes(Randomizer $random, string $child): array
    {
        $values = [];
        foreach (self::CATEGORIES as [, , $attributes, $children]) {
            foreach (isset($children[$child]) ? self::ATTRIBUTES[$attributes] : [] as [$id, , , $options]) {
                $values[$id] = $options[$random->getInt(0, count($options) - 1)];
            }
        }

        return $values;
    }

    /**
     * @param  non-empty-list<string>  $values
     * @param  int<1, max>  $count
     * @return list<string> in their order
     */
    private function some(Randomizer $random, array $values, int $count): array
    {
        $keys = $random->pickArrayKeys($values, $count);
        sort($keys);

        return array_map(fn (int|string $key) => $values[$key], $keys);
    }
}
