// The same rules as src/format.ts of storefront-web.
const LOCALE = 'vi-VN';

/** `amount` is an integer in the smallest unit, as in every contract: 150000 VND, or 1250 for 12.50 USD. */
export function formatMoney(amount: number, currency: string): string {
  const format = new Intl.NumberFormat(LOCALE, { style: 'currency', currency });
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 0));
}

const dateTime = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatDateTime(moment: string): string {
  return dateTime.format(new Date(moment));
}

const day = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});

/** Thứ Ba, 29/12 */
export function formatDay(moment: string): string {
  return day.format(new Date(moment));
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

/** A search without accents and capitals: every word has to be the start of a word. `ao` finds `Áo`, but not `Dao`. */
export function matches(text: string, search: string): boolean {
  const words = ` ${fold(text)}`;
  return fold(search)
    .split(/\s+/)
    .every((word) => words.includes(` ${word}`));
}
