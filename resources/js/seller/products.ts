/** The states of spec 01, in the order of the tabs. */
export const states = {
  draft: { name: 'Nháp', badge: 'plain' },
  waiting: { name: 'Chờ duyệt', badge: 'warn' },
  on_sale: { name: 'Đang bán', badge: 'good' },
  rejected: { name: 'Bị từ chối', badge: 'bad' },
  removed: { name: 'Đã gỡ', badge: 'plain' },
} as const;
export type State = keyof typeof states;

export type Product = {
  id: number;
  name: string;
  picture: string;
  price_from: number | null;
  price_to: number | null;
  currency: string;
  variants: number;
  status: State;
  reason: string | null;
  complete: boolean;
  changed_at: string;
};

export const LIST = '/thiet-ke/san-pham';
export const FORM = '/thiet-ke/san-pham/them';
export const nameOf = ({ name }: { name: string }) => name || 'Chưa đặt tên';
