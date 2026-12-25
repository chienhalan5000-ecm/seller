import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Phone } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { formatDateTime, formatDay, formatMoney } from '../../format.ts';
import { Button, buttonVariants } from '../../ui/button.tsx';
import { HandoverText } from '../HandoverNote.tsx';
import { Menu } from '../Menu.tsx';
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
import { headCell, useTable } from '../table.ts';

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
  const goodsTitle = status === 'waiting' ? 'Hàng cần gói' : 'Hàng trong đơn';
  const roles = useTable();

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

  const buttons = possible.map((action) => (
    <Button
      key={action}
      variant={action === 'cancel' ? 'outline' : 'default'}
      aria-haspopup="dialog"
      onClick={() => ask(action)}
    >
      {actionNames[action]}
    </Button>
  ));

  return (
    <div data-full-width className={`min-h-dvh bg-accent lg:pb-6 lg:pl-menu ${possible.length > 0 ? 'pb-28' : 'pb-4'}`}>
      <Head title={`Đơn ${id}`} />
      <Menu />
      <header className="sticky top-0 z-10 border-b border-border bg-background">
        <div className="mx-auto flex max-w-page items-center gap-1 p-1 lg:h-16 lg:max-w-wide lg:px-3">
          <Link
            href={`${ORDERS}?tab=${status}`}
            aria-label="Về danh sách đơn"
            className={buttonVariants({ variant: 'ghost', size: 'icon' })}
          >
            <ArrowLeft aria-hidden="true" />
          </Link>
          <h1 className="text-lead font-semibold">Đơn {id}</h1>
          {/* At the top of a desktop, and at the thumb on a phone; in both the focus comes to them where the eye does. */}
          {roles.wide && <div className="ml-auto flex gap-2 px-3">{buttons}</div>}
        </div>
      </header>

      <div
        ref={top}
        tabIndex={-1}
        className={`mb-2 px-3 py-3 outline-none lg:sticky lg:top-16.25 lg:z-10 lg:mb-0 lg:px-0 ${bandOf(order)}`}
      >
        <div className="lg:mx-auto lg:flex lg:max-w-wide lg:justify-between lg:gap-6 lg:px-6">
          <p>
            <strong>{states[status].name}.</strong> {status === 'waiting' ? <HandoverText {...order} /> : order.note}
          </p>
          {status !== 'waiting' && (
            <p className="text-small text-muted-foreground">
              {order.changed_at ? formatDateTime(order.changed_at) : 'Vừa xong'}
            </p>
          )}
        </div>
      </div>

      <div className="mx-auto grid max-w-page gap-2 lg:max-w-wide lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-4 lg:px-6 lg:py-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Section title={goodsTitle} count={pieces}>
          <table
            {...roles.table}
            aria-label={roles.wide ? goodsTitle : undefined}
            className="w-full max-lg:block lg:border-collapse"
          >
            <thead className="max-lg:hidden">
              <tr className="whitespace-nowrap">
                <th scope="col" className={`pl-0 ${headCell}`}>
                  Sản phẩm
                </th>
                <th scope="col" className={headCell}>
                  Phân loại
                </th>
                <th scope="col" className={`text-right ${headCell}`}>
                  Đơn giá
                </th>
                <th scope="col" className={`text-right ${headCell}`}>
                  Số lượng
                </th>
                <th scope="col" className={`pr-0 text-right ${headCell}`}>
                  Thành tiền
                </th>
              </tr>
            </thead>
            <tbody {...roles.body} className="max-lg:flex max-lg:flex-col max-lg:gap-3">
              {lines.map((line) => (
                <tr
                  key={line.name + line.variant}
                  {...roles.row}
                  className="border-border max-lg:grid max-lg:grid-cols-[4rem_minmax(0,1fr)] max-lg:grid-rows-[auto_auto_1fr] max-lg:gap-x-3 lg:border-t"
                >
                  <th scope="row" {...roles.cell} className="text-left max-lg:contents lg:py-3 lg:pr-3">
                    <div className="max-lg:contents lg:flex lg:items-center lg:gap-3">
                      <img
                        src={line.picture}
                        alt=""
                        className="size-16 shrink-0 rounded-box max-lg:row-span-3 lg:max-xl:size-12"
                      />
                      <p className="leading-normal font-semibold">{line.name}</p>
                    </div>
                  </th>
                  <td
                    {...roles.cell}
                    className="text-small text-muted-foreground max-lg:col-start-2 lg:px-3 xl:whitespace-nowrap"
                  >
                    <p>{line.variant}</p>
                  </td>
                  <td
                    {...roles.cell}
                    className="whitespace-nowrap text-muted-foreground max-lg:col-start-2 max-lg:row-start-3 lg:px-3 lg:text-right"
                  >
                    <p>{money(line.price)}</p>
                  </td>
                  <td
                    {...roles.cell}
                    className="max-lg:col-start-2 max-lg:row-start-3 max-lg:justify-self-end lg:px-3 lg:text-right"
                  >
                    <strong>x{line.quantity}</strong>
                  </td>
                  <td {...roles.cell} className="whitespace-nowrap max-lg:hidden lg:pl-3 lg:text-right">
                    {money(line.price * line.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <div className="flex flex-col gap-2 lg:row-span-2 lg:gap-4">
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
          <ol className="lg:grid lg:grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] lg:gap-y-4">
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

      {!roles.wide && possible.length > 0 && (
        <div className="bottom-bar">
          <div className="mx-auto flex max-w-page gap-2 *:flex-1 sm:justify-end sm:*:flex-none">{buttons}</div>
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
  return 'border-b border-border bg-background';
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="border-y border-border bg-background px-3 py-4 lg:rounded-box lg:border-x lg:p-5">
      <h2 className="mb-3 text-lead font-semibold">
        {title}
        {count !== undefined && ` (${count})`}
      </h2>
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
    <li className="relative flex gap-3 not-last:before:absolute not-last:before:bg-border max-lg:pb-4 max-lg:not-last:before:top-4 max-lg:not-last:before:-bottom-1 max-lg:not-last:before:left-1.25 max-lg:not-last:before:w-0.5 max-lg:last:pb-0 lg:flex-col lg:gap-2 lg:pr-2 lg:text-small lg:not-last:before:inset-x-0 lg:not-last:before:top-1.25 lg:not-last:before:h-0.5">
      <span
        aria-hidden="true"
        className={`relative mt-1.75 size-3 lg:mt-0 shrink-0 rounded-full border-2 ${done ? 'border-primary bg-primary' : 'border-input bg-background'}`}
      />
      <div className={done ? '' : 'text-muted-foreground'}>
        {!done && <span className="sr-only">Chưa tới: </span>}
        {children}
      </div>
    </li>
  );
}
