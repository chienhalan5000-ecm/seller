import { Link } from '@inertiajs/react';
import { formatDateTime, formatMoney } from '../format.ts';
import { Badge } from '../ui/badge.tsx';
import { buttonVariants } from '../ui/button.tsx';
import { HandoverNote } from './HandoverNote.tsx';
import { type Handover, ORDERS, type State, states } from './orders.ts';

export type Order = Handover & {
  id: string;
  status: State;
  note: string | null;
  changed_at: string | null;
  receiver: string;
  phone: string;
  item: { name: string; variant: string; quantity: number; picture: string };
  more: number;
  pieces: number;
  to_collect: number;
  currency: string;
};

const urgencies = {
  late: { name: 'Đã trễ', badge: 'bad' },
  soon: { name: 'Sắp trễ', badge: 'warn' },
  on_time: { name: 'Còn hạn', badge: 'plain' },
} as const;

/** The whole card opens the order. */
export function OrderCard({ order }: { order: Order }) {
  const { id, status, urgency, item } = order;
  const waiting = status === 'waiting';
  const { name, badge } = waiting && urgency ? urgencies[urgency] : states[status];
  // Nothing is collected for these any more.
  const lost = status === 'failed' || status === 'cancelled';
  return (
    <li className="relative rounded-box border border-border bg-background px-3 pb-3 hover:border-input lg:px-4">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border">
        <h2 className="text-small font-semibold">{id}</h2>
        <Badge variant={badge}>{name}</Badge>
      </div>
      <div className="mt-3 grid grid-cols-[4rem_1fr] gap-x-3 lg:grid-cols-[4rem_1fr_19rem_11rem_auto] lg:items-center lg:gap-x-6">
        <img src={item.picture} alt="" loading="lazy" className="size-16 rounded-box" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{item.name}</p>
          <p className="flex justify-between gap-3 text-small text-muted-foreground">
            <span className="truncate">{item.variant}</span>
            <span className="shrink-0">x{item.quantity}</span>
          </p>
          {order.more > 0 && <p className="text-small text-muted-foreground">và {order.more} sản phẩm khác</p>}
        </div>
        <div className="col-span-full mt-3 text-small lg:col-auto lg:mt-0">
          {waiting ? (
            <HandoverNote {...order} />
          ) : (
            <>
              <p>{order.note}</p>
              <p className="text-muted-foreground">
                {order.changed_at ? formatDateTime(order.changed_at) : 'Vừa xong'}
              </p>
            </>
          )}
        </div>
        <div className="col-span-full mt-3 flex items-center justify-between gap-3 border-t border-border pt-3 lg:contents">
          <div className="min-w-0 text-small text-muted-foreground lg:text-right">
            <p>
              {lost ? 'Không thu' : 'Thu hộ'}{' '}
              <span className={`text-body ${lost ? 'line-through' : 'font-bold text-primary'}`}>
                {formatMoney(order.to_collect, order.currency)}
              </span>
            </p>
            <p className="truncate">{order.receiver}</p>
            <p>{order.phone}</p>
          </div>
          <Link
            href={`${ORDERS}/${id}`}
            aria-label={`Xem đơn ${id}`}
            className={buttonVariants({ variant: 'outline', className: 'after:absolute after:inset-0' })}
          >
            Xem đơn
          </Link>
        </div>
      </div>
    </li>
  );
}
