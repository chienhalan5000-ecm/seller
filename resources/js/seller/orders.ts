// The rules of the order screens, without React.
import { matches } from '../format.ts';

export const ORDERS = '/thiet-ke/don-hang';

/** In the order of the tabs. */
export const states = {
  waiting: { name: 'Chờ giao hãng', badge: 'warn' },
  shipping: { name: 'Đang giao', badge: 'plain' },
  delivered: { name: 'Đã giao', badge: 'good' },
  failed: { name: 'Giao không thành', badge: 'bad' },
  cancelled: { name: 'Đã huỷ', badge: 'plain' },
} as const;
export type State = keyof typeof states;

/** Until when a waiting parcel has to be with the carrier. The server knows the working days. */
export type Handover = {
  urgency: 'on_time' | 'soon' | 'late' | null;
  deadline: string | null;
  cancelled_after: string | null;
};

/** `at` is null for what happened on this page a moment ago. */
export type OrderEvent = { at: string | null; text: string };

export type Action = 'hand_over' | 'cancel';

/** As soon as the carrier has the parcel, neither the shop nor the buyer can cancel. */
export const actions: Record<State, readonly Action[]> = {
  waiting: ['cancel', 'hand_over'],
  shipping: [],
  delivered: [],
  failed: [],
  cancelled: [],
};

export const cancelReasons = [
  'Hết hàng',
  'Shop ghi sai giá hoặc thông tin hàng',
  'Không liên lạc được với người mua',
  'Người mua nhờ shop huỷ',
  'Không gửi được tới địa chỉ này',
];

type Changing = { id: string; status: State; note: string | null; changed_at: string | null; events?: OrderEvent[] };
const changes = new Map<string, { status: State; note: string; event: string }>();

/** What the seller does in the design. Both pages know it until the browser loads the document again; nothing is sent. */
export function act(order: Changing, action: Action, reason?: string) {
  if (!actions[order.status].includes(action)) return;
  if (action === 'hand_over') {
    changes.set(order.id, {
      status: 'shipping',
      note: 'Shop đã báo giao cho hãng.',
      event: 'Đã giao cho hãng',
    });
  } else if (reason) {
    changes.set(order.id, { status: 'cancelled', note: `Shop huỷ: ${reason}.`, event: 'Shop huỷ đơn' });
  }
}

/** The number for the menu: every change takes one order away from those that wait. */
export const stillWaiting = (sent: number) => Math.max(0, sent - changes.size);

export function current<T extends Changing>(order: T): T {
  const change = changes.get(order.id);
  if (!change) return order;
  const { status, note, event } = change;
  return {
    ...order,
    status,
    note,
    changed_at: null,
    ...(order.events && { events: [...order.events, { at: null, text: event }] }),
  };
}

export function finds(order: { id: string; receiver: string }, words: string): boolean {
  return order.id.toLowerCase().includes(words.trim().toLowerCase()) || matches(order.receiver, words);
}
