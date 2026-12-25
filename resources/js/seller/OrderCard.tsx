import { Link } from '@inertiajs/react';
import { formatDateTime, formatMoney } from '../format.ts';
import { Badge } from '../ui/badge.tsx';
import { buttonVariants } from '../ui/button.tsx';
import { HandoverNote } from './HandoverNote.tsx';
import { type Handover, ORDERS, type State, states } from './orders.ts';
import { listCell, useTable } from './table.ts';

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

/** A row of the table, and on a phone a card that opens the order as a whole. */
export function OrderCard({ order }: { order: Order }) {
  const { id, status, urgency, item } = order;
  const { wide, row, cell } = useTable();
  const waiting = status === 'waiting';
  const { name, badge } = waiting && urgency ? urgencies[urgency] : states[status];
  // Nothing is collected for these any more.
  const lost = status === 'failed' || status === 'cancelled';

  const receiver = (
    <td
      key="receiver"
      {...cell}
      className={`text-small max-lg:col-span-full max-lg:row-start-5 max-lg:pr-30 max-lg:text-muted-foreground ${listCell}`}
    >
      <p className="max-lg:truncate">{order.receiver}</p>
      <p className="text-muted-foreground">{order.phone}</p>
    </td>
  );
  const amount = (
    <td
      key="amount"
      {...cell}
      className={`text-small text-muted-foreground max-lg:col-span-full max-lg:row-start-4 max-lg:mt-3 max-lg:border-t max-lg:border-border max-lg:pt-3 lg:text-right ${listCell}`}
    >
      <p>
        <span className={lost ? '' : 'lg:hidden'}>{lost ? 'Không thu' : 'Thu hộ'} </span>
        <span
          className={`text-body whitespace-nowrap lg:text-small ${lost ? 'line-through' : 'font-bold text-primary'}`}
        >
          {formatMoney(order.to_collect, order.currency)}
        </span>
      </p>
    </td>
  );
  const deadline = (
    <td
      key="deadline"
      {...cell}
      className={`text-small max-lg:col-span-full max-lg:row-start-3 max-lg:mt-3 ${listCell}`}
    >
      {waiting ? (
        <HandoverNote {...order} />
      ) : (
        <>
          <p>{order.note}</p>
          <p className="text-muted-foreground">{order.changed_at ? formatDateTime(order.changed_at) : 'Vừa xong'}</p>
        </>
      )}
    </td>
  );
  return (
    <tr
      {...row}
      className="max-lg:relative max-lg:grid max-lg:grid-cols-[4rem_minmax(0,1fr)] max-lg:gap-x-3 max-lg:rounded-box max-lg:border max-lg:border-border max-lg:bg-background max-lg:px-3 max-lg:pb-3 hover:border-input lg:hover:bg-accent"
    >
      <th
        scope="row"
        {...cell}
        className={`text-left font-normal max-lg:col-span-full max-lg:flex max-lg:min-h-11 max-lg:items-center max-lg:justify-between max-lg:gap-3 max-lg:border-b max-lg:border-border ${listCell}`}
      >
        <h2 className="text-small font-semibold">{id}</h2>
        <Badge variant={badge}>{name}</Badge>
      </th>
      <td {...cell} className={`max-lg:contents ${listCell}`}>
        <div className="max-lg:contents lg:flex lg:gap-3">
          <img
            src={item.picture}
            alt=""
            loading="lazy"
            className="size-16 shrink-0 rounded-box max-lg:mt-3 lg:size-12 lg:max-xl:hidden"
          />
          <div className="min-w-0 max-lg:mt-3 lg:flex-1">
            <p className="truncate font-semibold lg:max-xl:line-clamp-2 lg:max-xl:whitespace-normal">{item.name}</p>
            <p className="flex justify-between gap-3 text-small text-muted-foreground">
              <span className="truncate">{item.variant}</span>
              <span className="shrink-0">x{item.quantity}</span>
            </p>
            {order.more > 0 && <p className="text-small text-muted-foreground">và {order.more} sản phẩm khác</p>}
          </div>
        </div>
      </td>
      {/* The columns, and on a phone the order in which the card shows them. */}
      {wide ? [receiver, amount, deadline] : [deadline, amount, receiver]}
      <td
        {...cell}
        className={`max-lg:col-span-full max-lg:row-span-2 max-lg:row-start-4 max-lg:mt-6.25 max-lg:self-center max-lg:justify-self-end lg:text-right ${listCell}`}
      >
        <Link
          href={`${ORDERS}/${id}`}
          aria-label={`Xem đơn ${id}`}
          className={buttonVariants({
            variant: 'outline',
            size: 'row',
            className: 'max-lg:after:absolute max-lg:after:inset-0',
          })}
        >
          Xem đơn
        </Link>
      </td>
    </tr>
  );
}
