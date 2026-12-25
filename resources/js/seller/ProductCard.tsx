import { Link } from '@inertiajs/react';
import { CircleAlert, Ellipsis } from 'lucide-react';
import { formatDateTime, formatMoney } from '../format.ts';
import { Badge } from '../ui/badge.tsx';
import { Button, buttonVariants } from '../ui/button.tsx';
import { FORM, nameOf, type Product, states } from './products.ts';
import { listCell, useTable } from './table.ts';

function priceRange({ price_from: from, price_to: to, currency }: Product): string {
  if (from === null || to === null) return 'Chưa có giá';
  return from === to ? formatMoney(from, currency) : `${formatMoney(from, currency)} – ${formatMoney(to, currency)}`;
}

type Actions = { onSend: () => void; onMore: () => void };

/** A row of the table, and a card on a phone: there the cells are places in the grid of the row. */
export function ProductCard({ product, ...actions }: { product: Product } & Actions) {
  const { name, badge } = states[product.status];
  const { row, cell } = useTable();
  return (
    <tr
      {...row}
      className="max-lg:grid max-lg:grid-cols-[5rem_minmax(0,1fr)] max-lg:grid-rows-[min-content_auto_1fr] max-lg:gap-x-3 max-lg:rounded-box max-lg:border max-lg:border-border max-lg:bg-background max-lg:p-3 lg:hover:bg-accent"
    >
      <th scope="row" {...cell} className={`text-left font-normal max-lg:contents ${listCell}`}>
        <div className="max-lg:contents lg:flex lg:gap-3">
          <img
            src={product.picture}
            alt=""
            loading="lazy"
            className="size-20 shrink-0 rounded-box max-lg:row-span-3 lg:size-12"
          />
          <div className="max-lg:contents lg:min-w-0">
            <h2 className="line-clamp-2 leading-normal font-semibold">{nameOf(product)}</h2>
            <p className="text-small text-muted-foreground max-lg:col-start-2 max-lg:row-start-3">
              {factOf(product)}
              <span className="lg:hidden">
                {' ·'} <span className="whitespace-nowrap">Sửa {formatDateTime(product.changed_at)}</span>
              </span>
            </p>
            {product.reason && (
              <p className="flex gap-2 text-small max-lg:col-span-full max-lg:row-start-4 max-lg:mt-3 max-lg:rounded-box max-lg:bg-bad-soft max-lg:px-3 max-lg:py-2 lg:mt-1">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-bad" />
                <span>
                  <strong>{product.status === 'removed' ? 'Lý do gỡ:' : 'Lý do từ chối:'}</strong> {product.reason}
                </span>
              </p>
            )}
          </div>
        </div>
      </th>
      <td
        {...cell}
        className={`max-lg:col-start-2 max-lg:row-start-2 max-lg:mt-1 lg:text-right ${listCell} ${product.price_from === null ? 'text-muted-foreground' : 'font-bold text-primary'}`}
      >
        <p>{priceRange(product)}</p>
      </td>
      <td
        {...cell}
        className={`max-lg:col-span-full max-lg:row-start-5 max-lg:mt-3 max-lg:flex max-lg:items-center max-lg:border-t max-lg:border-border max-lg:pt-3 ${listCell}`}
      >
        <p>
          <Badge variant={badge}>{name}</Badge>
        </p>
      </td>
      <td {...cell} className={`text-muted-foreground max-lg:hidden ${listCell}`}>
        {formatDateTime(product.changed_at)}
      </td>
      <td
        {...cell}
        className={`max-lg:col-span-full max-lg:row-start-5 max-lg:mt-3 max-lg:justify-self-end max-lg:pt-3.25 ${listCell}`}
      >
        <div className="flex justify-end gap-2">
          <Buttons product={product} {...actions} />
        </div>
      </td>
    </tr>
  );
}

function factOf({ variants, complete }: Product): string {
  if (!complete) return 'Chưa điền đủ';
  return variants > 0 ? `${variants} phân loại` : 'Không phân loại';
}

function Buttons({ product, onSend, onMore }: { product: Product } & Actions) {
  const { id, status, complete } = product;
  const mayEdit = status === 'draft' || status === 'rejected';
  const open = status === 'rejected' ? 'Sửa để gửi lại' : mayEdit ? 'Sửa' : 'Xem';
  const label = (action: string) => `${action}: ${nameOf(product)}`;
  return (
    <>
      <Link
        className={buttonVariants({ variant: 'outline', size: 'row' })}
        href={`${FORM}?id=${id}`}
        aria-label={label(open)}
      >
        {open}
      </Link>
      {status === 'draft' && complete && (
        <Button variant="outline" size="row" onClick={onSend} aria-label={label('Gửi duyệt')}>
          Gửi duyệt
        </Button>
      )}
      {status !== 'removed' && (
        <Button
          variant="outline"
          size="rowIcon"
          aria-haspopup="dialog"
          aria-label={label('Thao tác khác')}
          onClick={onMore}
        >
          <Ellipsis aria-hidden="true" />
        </Button>
      )}
    </>
  );
}
