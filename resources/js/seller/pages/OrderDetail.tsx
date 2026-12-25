import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Phone } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { formatDateTime, formatDay, formatMoney } from '../../format.ts';
import { Button, buttonVariants } from '../../ui/button.tsx';
import { HandoverText } from '../HandoverNote.tsx';
import { Notice } from '../Notice.tsx';
import { LOAD_FAILED, useOnDemand } from '../on-demand.ts';
import {
  act,
  type Action,
  actions,
  current,
  type Handover,
  type OrderEvent,
  ORDERS,
  type State,
  states,
} from '../orders.ts';

type Order = Handover & {
  id: string;
  status: State;
  note: string | null;
  changed_at: string | null;
  receiver: { name: string; phone: string; address: string };
  lines: { name: string; variant: string; picture: string; price: number; quantity: number }[];
  amounts: {
    goods: number;
    voucher: number;
    shipping: number;
    to_collect: number;
    commission: number;
    tax: number;
    expected: number;
  };
  /** What the shop pays for a parcel that came back. */
  freight: number | null;
  currency: string;
  events: OrderEvent[];
};

const actionNames: Record<Action, string> = { cancel: 'Huỷ đơn', hand_over: 'Đã giao cho hãng' };
const doneTexts: Record<Action, string> = {
  cancel: 'Đã huỷ đơn. Đây là bản xem thử nên không có gì được gửi đi.',
  hand_over: 'Đã ghi nhận kiện giao cho hãng. Đây là bản xem thử nên không có gì được gửi đi.',
};

/** The design of ECM-45: one parcel, with what the shop can do now. Nothing is sent, and a reload brings it all back. */
export default function OrderDetail({ order: sent }: { order: Order }) {
  const [order, setOrder] = useState(() => current(sent));
  const [notice, setNotice] = useState('');
  const [OrderSheet, loadSheet] = useOnDemand(async () => (await import('../OrderSheet.tsx')).OrderSheet);
  // The action stays while the sheet moves out.
  const [sheet, setSheet] = useState<{ action: Action; open: boolean } | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const { id, status, lines, amounts, receiver } = order;
  const money = (amount: number) => formatMoney(amount, order.currency);
  const pieces = lines.reduce((sum, { quantity }) => sum + quantity, 0);
  const possible = actions[status];

  const ask = (action: Action) => {
    setNotice('');
    setSheet({ action, open: true });
    loadSheet().catch(() => setNotice(LOAD_FAILED));
  };
  const confirm = (action: Action, reason?: string) => {
    act(order, action, reason);
    setOrder(current(sent));
    setSheet({ action, open: false });
    setNotice(doneTexts[action]);
    top.current?.focus(); // the button that opened the sheet is gone
  };

  return (
    <div data-full-width className={`min-h-dvh bg-accent ${possible.length > 0 ? 'pb-28' : 'pb-4'}`}>
      <Head title={`Đơn ${id}`} />
      <header className="sticky top-0 z-10 border-b border-border bg-background">
        <div className="mx-auto flex max-w-page items-center gap-1 p-1 lg:px-3">
          <Link
            href={`${ORDERS}?tab=${status}`}
            aria-label="Về danh sách đơn"
            className={buttonVariants({ variant: 'ghost', size: 'icon' })}
          >
            <ArrowLeft aria-hidden="true" />
          </Link>
          <h1 className="text-lead font-semibold">Đơn {id}</h1>
        </div>
      </header>

      <div className="mx-auto grid max-w-page gap-2 lg:grid-cols-[1fr_24rem] lg:grid-rows-[auto_auto_1fr] lg:gap-4 lg:p-5">
        <div
          ref={top}
          tabIndex={-1}
          className={`px-3 py-3 outline-none lg:col-span-full lg:rounded-box lg:px-5 ${bandOf(order)}`}
        >
          <p>
            <strong>{states[status].name}.</strong> {status === 'waiting' ? <HandoverText {...order} /> : order.note}
          </p>
          {status !== 'waiting' && (
            <p className="text-small text-muted-foreground">
              {order.changed_at ? formatDateTime(order.changed_at) : 'Vừa xong'}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 lg:gap-4">
          <Section title={`${status === 'waiting' ? 'Hàng cần gói' : 'Hàng trong đơn'} (${pieces})`}>
            <ul className="flex flex-col gap-3">
              {lines.map((line) => (
                <li key={line.name + line.variant} className="grid grid-cols-[4rem_1fr] gap-x-3">
                  <img src={line.picture} alt="" className="size-16 rounded-box" />
                  <div className="min-w-0">
                    <p className="leading-normal font-semibold">{line.name}</p>
                    <p className="text-small text-muted-foreground">{line.variant}</p>
                    <p className="flex justify-between gap-3">
                      <span className="text-muted-foreground">{money(line.price)}</span>
                      <strong>x{line.quantity}</strong>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Người nhận">
            <p className="font-semibold">{receiver.name}</p>
            <p className="text-balance">{receiver.address}</p>
            <a
              href={`tel:${receiver.phone.replaceAll(' ', '')}`}
              className="link -mb-2 inline-flex min-h-11 items-center gap-2"
            >
              <Phone aria-hidden="true" className="size-5" /> {receiver.phone}
            </a>
          </Section>
        </div>

        <div className="flex flex-col gap-2 lg:row-span-2 lg:gap-4">
          <Section title="Tiền thu hộ">
            <Sum
              rows={[
                ['Tiền hàng', money(amounts.goods)],
                ...(amounts.voucher > 0 ? [['Voucher của sàn', money(-amounts.voucher)] as const] : []),
                ['Cước vận chuyển', money(amounts.shipping)],
              ]}
              total={
                status === 'failed' || status === 'cancelled'
                  ? ['Không thu', <s key="total">{money(amounts.to_collect)}</s>]
                  : ['Hãng thu khi giao', <Strong key="total">{money(amounts.to_collect)}</Strong>]
              }
            />
          </Section>
          {status !== 'cancelled' && order.freight === null && (
            <Section title="Shop nhận (dự kiến)">
              <Sum
                rows={[
                  ['Tiền hàng', money(amounts.goods)],
                  ['Hoa hồng của sàn 8%', money(-amounts.commission)],
                  ['Thuế khấu trừ 1,5% (giả định)', money(-amounts.tax)],
                ]}
                total={['Dự kiến', <strong key="total">{money(amounts.expected)}</strong>]}
              />
              <p className="mt-3 text-small text-muted-foreground">
                {amounts.voucher > 0 && 'Voucher của sàn do sàn chịu. '}Giao xong, tiền vào số dư chờ. Từ ngày thứ 8,
                tiền sang số dư khả dụng nếu sàn đã nhận đủ tiền thu hộ.
              </p>
            </Section>
          )}
          {order.freight !== null && (
            <Section title="Shop chịu (dự kiến)">
              <Sum rows={[]} total={['Cước giao và hoàn', <strong key="total">{money(-order.freight)}</strong>]} />
              <p className="mt-3 text-small text-muted-foreground">
                Tối đa {money(40_000)} mỗi kiện, phần vượt do sàn chịu. Hàng trở về nên shop không nhận tiền hàng và
                không mất hoa hồng.
              </p>
            </Section>
          )}
        </div>

        <Section title="Các mốc">
          <ol>
            {order.events.map(({ at, text }) => (
              <Step key={text} done>
                {text}
                <span className="block text-small text-muted-foreground">{at ? formatDateTime(at) : 'Vừa xong'}</span>
              </Step>
            ))}
            {status === 'waiting' && order.deadline && (
              <Step>
                Giao cho hãng
                <span className="block text-small">Hạn {formatDay(order.deadline)}</span>
              </Step>
            )}
            {(status === 'waiting' || status === 'shipping') && <Step>Hãng giao xong cho người nhận</Step>}
          </ol>
        </Section>
      </div>

      {possible.length > 0 && (
        <div className="bottom-bar">
          <div className="mx-auto flex max-w-page gap-2 *:flex-1 sm:justify-end sm:*:flex-none lg:px-5">
            {possible.map((action) => (
              <Button
                key={action}
                variant={action === 'cancel' ? 'outline' : 'default'}
                aria-haspopup="dialog"
                onClick={() => ask(action)}
              >
                {actionNames[action]}
              </Button>
            ))}
          </div>
        </div>
      )}
      <Notice onClose={() => setNotice('')}>{notice}</Notice>
      {OrderSheet && sheet && (
        <OrderSheet
          {...sheet}
          id={id}
          summary={`${pieces} món, thu hộ ${money(amounts.to_collect)}`}
          onOpenChange={(open) => setSheet({ ...sheet, open })}
          onConfirm={(reason) => confirm(sheet.action, reason)}
        />
      )}
    </div>
  );
}

function bandOf({ status, urgency }: Order): string {
  if (status === 'failed' || (status === 'waiting' && urgency === 'late')) return 'bg-bad-soft';
  if (status === 'waiting' && urgency === 'soon') return 'bg-warn-soft';
  if (status === 'delivered') return 'bg-good-soft';
  return 'border-b border-border bg-background lg:border';
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-y border-border bg-background px-3 py-4 lg:rounded-box lg:border-x lg:p-5">
      <h2 className="mb-3 text-lead font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Strong({ children }: { children: ReactNode }) {
  return <strong className="text-lead text-primary">{children}</strong>;
}

/** Lines of a sum, and under them the result. */
function Sum({ rows, total }: { rows: (readonly [string, string])[]; total: [string, ReactNode] }) {
  return (
    <dl>
      {rows.map(([name, amount]) => (
        <div key={name} className="flex justify-between gap-3 py-0.5">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="whitespace-nowrap">{amount}</dd>
        </div>
      ))}
      <div
        className={`flex items-baseline justify-between gap-3 ${rows.length > 0 ? 'mt-2 border-t border-border pt-2' : ''}`}
      >
        <dt className="font-semibold">{total[0]}</dt>
        <dd className="whitespace-nowrap">{total[1]}</dd>
      </div>
    </dl>
  );
}

/** One point of the way of the parcel. The ones to come are hollow, and a screen reader hears it. */
function Step({ done, children }: { done?: boolean; children: ReactNode }) {
  return (
    <li className="relative flex gap-3 pb-4 not-last:before:absolute not-last:before:top-4 not-last:before:-bottom-1 not-last:before:left-1.25 not-last:before:w-0.5 not-last:before:bg-border last:pb-0">
      <span
        aria-hidden="true"
        className={`relative mt-1.75 size-3 shrink-0 rounded-full border-2 ${done ? 'border-primary bg-primary' : 'border-input bg-background'}`}
      />
      <div className={done ? '' : 'text-muted-foreground'}>
        {!done && <span className="sr-only">Chưa tới: </span>}
        {children}
      </div>
    </li>
  );
}
