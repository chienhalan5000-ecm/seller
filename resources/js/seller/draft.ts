// The product form without its screen: variants, prices, and what is checked before a product is sent for approval. The
// server has to check the same again (ECM-7), because everybody can send a request without this page.
import { formatMoney } from '../format.ts';

export type Attribute = { id: string; name: string; required: boolean; options: { name: string }[] };
export type Category = {
  id: string;
  name: string;
  attributes: Attribute[];
  /** `picture` is missing when no product shows this category yet. */
  children: { id: string; name: string; picture?: string | null }[];
};
export type Group = { name: string; values: string[] };
/** `prices` is keyed by `priceKey`. It may hold more than the combinations of today, see `withGroups`. */
export type Draft = {
  name: string;
  categoryId: string;
  description: string;
  attributes: Record<string, string>;
  groups: Group[];
  prices: Record<string, number | undefined>;
};
/** `field` is the id of the element that gets the focus. */
export type Problem = { field: string; text: string };

export const limits = {
  nameFrom: 10,
  nameTo: 120,
  description: 3000,
  groups: 2,
  values: 20,
  value: 20,
  priceFrom: 1000,
  priceTo: 500_000_000,
};

export const emptyDraft: Draft = { name: '', categoryId: '', description: '', attributes: {}, groups: [], prices: {} };

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');
const same = (a: string, b: string) => tidy(a).toLocaleLowerCase('vi') === tidy(b).toLocaleLowerCase('vi');
/** What a reader counts as characters, after the spaces around the text are gone. */
export const lengthOf = (text: string) => Array.from(text.trim().normalize('NFC')).length;

export const priceKey = (values: string[]) => JSON.stringify(values);

/** Every variant as its values, one per group. Without groups there is one, with no values. */
export function combinations(groups: Group[]): string[][] {
  const filled = groups.filter(({ values }) => values.length > 0);
  if (groups.length > 0 && filled.length === 0) return [];
  return filled.reduce<string[][]>(
    (rows, { values }) => rows.flatMap((row) => values.map((value) => [...row, value])),
    [[]],
  );
}

export function addValue(group: Group, text: string): { values: string[]; problem: string } {
  const value = tidy(text);
  const refuse = (problem: string) => ({ values: group.values, problem });
  const twin = group.values.find((other) => same(other, value));
  if (!value) return refuse('');
  if (twin) return refuse(`Đã có “${twin}”`);
  if (lengthOf(value) > limits.value) return refuse(`Mỗi giá trị dài tối đa ${limits.value} ký tự`);
  if (group.values.length >= limits.values) return refuse(`Mỗi nhóm có tối đa ${limits.values} giá trị`);
  return { values: [...group.values, value], problem: '' };
}

/**
 * Changes the groups and keeps the prices. Old ones stay, so that a value that comes back has its price again. With a new
 * group each variant starts with the price it had before: `Đen` 150.000 gives `Đen, M` and `Đen, L` the same.
 */
export function withGroups(draft: Draft, groups: Group[]): Draft {
  const prices = { ...draft.prices };
  const old = combinations(draft.groups);
  const before = old.length > 0 ? old : [[]]; // the first group is still empty, so the price without variants counts
  for (const values of combinations(groups)) {
    const wider = before.find((some) => some.every((value) => values.includes(value)));
    if (wider) prices[priceKey(values)] ??= draft.prices[priceKey(wider)];
  }
  return { ...draft, groups, prices };
}

export function withOnePrice(draft: Draft, price: number): Draft {
  const all = combinations(draft.groups).map((values) => [priceKey(values), price] as const);
  return { ...draft, prices: { ...draft.prices, ...Object.fromEntries(all) } };
}

/** What a buyer sees on the card of the product. `from`: other variants cost more. */
export function lowestPrice(draft: Draft): { price: number; from: boolean } | undefined {
  const prices = combinations(draft.groups).flatMap((values) => draft.prices[priceKey(values)] ?? []);
  return prices.length > 0 ? { price: Math.min(...prices), from: new Set(prices).size > 1 } : undefined;
}

const dots = new Intl.NumberFormat('vi-VN');
export const priceText = (price: number | undefined) => (price === undefined ? '' : dots.format(price));

/** The text of a price field after a key: only digits, with dots. The cursor stays behind the same digit. */
export function typePrice(typed: string, cursor: number): { text: string; cursor: number; price: number | undefined } {
  const digits = typed
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, 12);
  const price = digits ? Number(digits) : undefined;
  const text = priceText(price);
  const behind = typed.slice(cursor).replace(/\D/g, '').length;
  let position = text.length;
  for (let left = behind; left > 0 && position > 0; position--) if (text[position - 1] !== '.') left--;
  if (text[position - 1] === '.') position--;
  return { text, cursor: position, price };
}

export function categoryOf(categories: Category[], childId: string) {
  const parent = categories.find(({ children }) => children.some(({ id }) => id === childId));
  return parent && { parent, child: parent.children.find(({ id }) => id === childId)! };
}

/** The chosen option, or nothing when it belongs to the attribute of another category. */
export function attributeValue(draft: Draft, { id, options }: Attribute): string {
  return options.find(({ name }) => name === draft.attributes[id])?.name ?? '';
}

export function priceProblems(draft: Draft): Problem[] {
  return combinations(draft.groups).flatMap((values, index) => {
    const price = draft.prices[priceKey(values)];
    const text =
      price === undefined
        ? 'Nhập giá'
        : price < limits.priceFrom
          ? `Giá thấp nhất là ${formatMoney(limits.priceFrom, 'VND')}`
          : price > limits.priceTo
            ? `Giá cao nhất là ${formatMoney(limits.priceTo, 'VND')}`
            : '';
    return text ? [{ field: `price-${index}`, text }] : [];
  });
}

/** Everything that stops a product from being sent, from top to bottom of the form. A draft may be saved with all of it. */
export function problems(draft: Draft, categories: Category[]): Problem[] {
  const found: Problem[] = [];
  const check = (field: string, text: string | false) => text && found.push({ field, text });

  const name = lengthOf(draft.name);
  check('name', name === 0 && 'Nhập tên sản phẩm');
  check('name', name > 0 && name < limits.nameFrom && `Tên cần ít nhất ${limits.nameFrom} ký tự, hiện có ${name}`);
  check('name', name > limits.nameTo && `Tên dài tối đa ${limits.nameTo} ký tự, hiện có ${name}`);

  const category = categoryOf(categories, draft.categoryId);
  check('category', !category && 'Chọn ngành hàng');

  const description = lengthOf(draft.description);
  check('description', description === 0 && 'Nhập mô tả sản phẩm');
  check('description', description > limits.description && `Mô tả dài tối đa ${limits.description} ký tự`);

  for (const attribute of category?.parent.attributes ?? []) {
    const missing = attribute.required && !attributeValue(draft, attribute);
    check(`attribute-${attribute.id}`, missing && `Chọn ${attribute.name.toLocaleLowerCase('vi')}`);
  }

  draft.groups.forEach((group, index) => {
    const twin = draft.groups.slice(0, index).some((other) => same(other.name, group.name));
    check(`group-${index}-name`, !group.name.trim() && 'Đặt tên cho nhóm phân loại');
    check(`group-${index}-name`, group.name.trim() !== '' && twin && 'Hai nhóm phải có tên khác nhau');
    check(`group-${index}-value`, group.values.length === 0 && 'Thêm ít nhất một giá trị');
  });

  return [...found, ...priceProblems(draft)];
}
