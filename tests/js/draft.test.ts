// The rules of the product form: variants, prices and what is checked before a product is sent.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addValue,
  type Category,
  combinations,
  type Draft,
  emptyDraft,
  lowestPrice,
  priceKey,
  problems,
  typePrice,
  withGroups,
  withOnePrice,
} from '../../resources/js/seller/draft.ts';
import { matches } from '../../resources/js/format.ts';

const categories: Category[] = [
  {
    id: 'women',
    name: 'Thời trang nữ',
    attributes: [
      { id: 'material', name: 'Chất liệu', required: true, options: [{ name: 'Cotton' }, { name: 'Lụa' }] },
      { id: 'origin', name: 'Xuất xứ', required: false, options: [{ name: 'Việt Nam' }] },
    ],
    children: [{ id: 'women-shirt', name: 'Áo thun nữ' }],
  },
  {
    id: 'food',
    name: 'Thực phẩm',
    attributes: [{ id: 'weight', name: 'Khối lượng', required: true, options: [{ name: '500 g' }] }],
    children: [{ id: 'coffee', name: 'Cà phê' }],
  },
];

const complete: Draft = {
  name: 'Áo thun cổ tròn',
  categoryId: 'women-shirt',
  description: 'Vải cotton dày vừa, giặt máy được.',
  attributes: { material: 'Cotton' },
  groups: [],
  prices: { [priceKey([])]: 150_000 },
};
const colours = { name: 'Màu sắc', values: ['Đen', 'Trắng'] };
const sizes = { name: 'Kích cỡ', values: ['M', 'L'] };
const fields = (draft: Draft) => problems(draft, categories).map(({ field }) => field);

test('the combinations of up to two groups, in the order of the groups', () => {
  assert.deepEqual(combinations([]), [[]]); // no variants: one price
  assert.deepEqual(combinations([colours]), [['Đen'], ['Trắng']]);
  assert.deepEqual(combinations([colours, sizes]), [
    ['Đen', 'M'],
    ['Đen', 'L'],
    ['Trắng', 'M'],
    ['Trắng', 'L'],
  ]);
  // While a group is still empty the other one keeps its prices on the screen.
  assert.deepEqual(combinations([colours, { name: '', values: [] }]), [['Đen'], ['Trắng']]);
  assert.deepEqual(combinations([{ name: 'Màu sắc', values: [] }]), []);
});

test('a value is tidied, and refused when it is there already, too long or one too many', () => {
  assert.deepEqual(addValue(sizes, '  Rất   lớn '), { values: ['M', 'L', 'Rất lớn'], problem: '' });
  assert.deepEqual(addValue(sizes, '   '), { values: ['M', 'L'], problem: '' });
  assert.deepEqual(addValue(colours, 'đen'), { values: ['Đen', 'Trắng'], problem: 'Đã có “Đen”' });
  assert.deepEqual(addValue({ name: '', values: ['Bơ'] }, 'Bò').values, ['Bơ', 'Bò']); // other words
  assert.match(addValue(sizes, 'x'.repeat(21)).problem, /20 ký tự/);
  const full = { name: '', values: Array.from({ length: 20 }, (_, n) => `${n}`) };
  assert.match(addValue(full, 'x').problem, /20 giá trị/);
});

test('prices survive a change of the groups', () => {
  // As on the screen: first an empty group, then its values.
  const one = withGroups(withGroups(complete, [{ name: '', values: [] }]), [colours]);
  assert.deepEqual(
    combinations(one.groups).map((values) => one.prices[priceKey(values)]),
    [150_000, 150_000],
  );
  one.prices[priceKey(['Trắng'])] = 170_000;
  const two = withGroups(one, [colours, sizes]);
  assert.deepEqual(
    combinations(two.groups).map((values) => two.prices[priceKey(values)]),
    [150_000, 150_000, 170_000, 170_000],
  );
  two.prices[priceKey(['Đen', 'L'])] = 160_000;
  // Taking a value away and putting it back.
  const back = withGroups(withGroups(two, [colours, { ...sizes, values: ['M'] }]), [colours, sizes]);
  assert.equal(back.prices[priceKey(['Đen', 'L'])], 160_000);
  // A new value has no price yet.
  const more = withGroups(two, [{ ...colours, values: ['Đen', 'Trắng', 'Hồng'] }, sizes]);
  assert.equal(more.prices[priceKey(['Hồng', 'M'])], undefined);
});

test('one price for all variants replaces every price', () => {
  const draft = withOnePrice(withGroups(complete, [colours, sizes]), 99_000);
  assert.deepEqual(
    combinations(draft.groups).map((values) => draft.prices[priceKey(values)]),
    [99_000, 99_000, 99_000, 99_000],
  );
});

test('a price gets its dots while it is typed, and the cursor stays where it was', () => {
  assert.deepEqual(typePrice('1500', 4), { text: '1.500', cursor: 5, price: 1500 });
  assert.deepEqual(typePrice('1.50000', 7), { text: '150.000', cursor: 7, price: 150_000 });
  assert.deepEqual(typePrice('19.500', 2), { text: '19.500', cursor: 2, price: 19_500 });
  assert.deepEqual(typePrice('12.345.000', 1), { text: '12.345.000', cursor: 1, price: 12_345_000 });
  assert.deepEqual(typePrice('150.000 ₫', 9), { text: '150.000', cursor: 7, price: 150_000 }); // pasted
  assert.deepEqual(typePrice('abc', 3), { text: '', cursor: 0, price: undefined });
  assert.deepEqual(typePrice('0050', 4), { text: '50', cursor: 2, price: 50 });
});

test('an empty form names every field that is missing, from top to bottom', () => {
  assert.deepEqual(problems(emptyDraft, categories), [
    { field: 'name', text: 'Nhập tên sản phẩm' },
    { field: 'category', text: 'Chọn ngành hàng' },
    { field: 'description', text: 'Nhập mô tả sản phẩm' },
    { field: 'price-0', text: 'Nhập giá' },
  ]);
});

test('a complete product has no problem, with and without variants', () => {
  assert.deepEqual(fields(complete), []);
  assert.deepEqual(fields(withGroups(complete, [colours, sizes])), []);
});

test('names, attributes, groups and prices are checked', () => {
  assert.deepEqual(problems({ ...complete, name: ' Áo ' }, categories), [
    { field: 'name', text: 'Tên cần ít nhất 10 ký tự, hiện có 2' },
  ]);
  assert.deepEqual(fields({ ...complete, name: 'a'.repeat(121) }), ['name']);
  assert.deepEqual(fields({ ...complete, description: 'a'.repeat(3001) }), ['description']);

  // The attributes belong to the category. A value of another category does not count.
  assert.deepEqual(problems({ ...complete, attributes: {} }, categories), [
    { field: 'attribute-material', text: 'Chọn chất liệu' },
  ]);
  assert.deepEqual(fields({ ...complete, categoryId: 'coffee' }), ['attribute-weight']);
  assert.deepEqual(fields({ ...complete, attributes: { material: 'Gỗ' } }), ['attribute-material']);

  const unnamed = withGroups(complete, [
    { name: ' ', values: ['Đen'] },
    { name: 'Kích cỡ', values: [] },
  ]);
  assert.deepEqual(fields(unnamed), ['group-0-name', 'group-1-value']);
  assert.deepEqual(fields(withGroups(complete, [colours, { ...sizes, name: 'màu sắc' }])), ['group-1-name']);

  // Spec 01: not sent while a variant has no price.
  const draft = withGroups(complete, [colours, sizes]);
  delete draft.prices[priceKey(['Trắng', 'M'])];
  assert.deepEqual(problems(draft, categories), [{ field: 'price-2', text: 'Nhập giá' }]);
  assert.match(problems(withOnePrice(complete, 999), categories)[0]!.text, /thấp nhất/);
  assert.match(problems(withOnePrice(complete, 500_000_001), categories)[0]!.text, /cao nhất/);
});

test('a search ignores accents and capitals, and looks at the start of words', () => {
  assert.equal(matches('Áo Đầm ĐỎ', 'ao do'), true);
  assert.equal(matches('Áo thun nữ', ' ÁO th '), true);
  assert.equal(matches('Áo thun nữ', ''), true);
  assert.equal(matches('Dao và thớt', 'ao'), false);
  assert.equal(matches('Áo thun nữ', 'ao polo'), false);
});

test('the preview shows the lowest price of the variants of today, and whether others cost more', () => {
  assert.equal(lowestPrice(emptyDraft), undefined);
  assert.deepEqual(lowestPrice(complete), { price: 150_000, from: false });
  const draft = withGroups(complete, [sizes]);
  assert.deepEqual(lowestPrice(draft), { price: 150_000, from: false });
  const prices = { ...draft.prices, [priceKey(['L'])]: 120_000, [priceKey(['XL'])]: 1000 };
  assert.deepEqual(lowestPrice({ ...draft, prices }), { price: 120_000, from: true }); // XL is not offered
  assert.equal(lowestPrice({ ...draft, prices: {} }), undefined);
});
