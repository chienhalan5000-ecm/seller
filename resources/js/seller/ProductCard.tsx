import { Link } from '@inertiajs/react';
import { CircleAlert, Ellipsis, Tag, Trash2 } from 'lucide-react';
import { formatDateTime, formatMoney } from '../format.ts';
import { Badge } from '../ui/badge.tsx';
import { Button, buttonVariants } from '../ui/button.tsx';
import { Sheet, SheetClose, SheetContent, SheetTrigger } from '../ui/sheet.tsx';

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

export const FORM = '/thiet-ke/san-pham/them';
export const nameOf = ({ name }: { name: string }) => name || 'Chưa đặt tên';

function priceRange({ price_from: from, price_to: to, currency }: Product): string {
  if (from === null || to === null) return 'Chưa có giá';
  return from === to ? formatMoney(from, currency) : `${formatMoney(from, currency)} – ${formatMoney(to, currency)}`;
}

type Actions = { onSend: () => void; onDelete: () => void };

/** One column of facts on a phone, one line from 1024 px. */
export function ProductCard({ product, ...actions }: { product: Product } & Actions) {
  const { name, badge } = states[product.status];
  return (
    <li className="grid grid-cols-[5rem_1fr] gap-x-3 rounded-box border border-border bg-background p-3 lg:grid-cols-[4rem_1fr_13rem_6rem_15rem] lg:items-center lg:gap-x-5 lg:px-4">
      <img src={product.picture} alt="" loading="lazy" className="size-20 rounded-box lg:size-16" />
      <div className="min-w-0 lg:contents">
        <div className="min-w-0">
          <h2 className="line-clamp-2 leading-normal font-semibold">{nameOf(product)}</h2>
          <p className="hidden text-small text-muted-foreground lg:block">
            <Facts product={product} />
          </p>
        </div>
        <p
          className={`mt-1 lg:mt-0 lg:text-right ${product.price_from === null ? 'text-muted-foreground' : 'font-bold text-primary'}`}
        >
          {priceRange(product)}
        </p>
        <p className="text-small text-muted-foreground lg:hidden">
          <Facts product={product} />
        </p>
      </div>
      {product.reason && (
        <p className="col-span-full mt-3 flex gap-2 rounded-box bg-bad-soft px-3 py-2 text-small lg:order-last">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-bad" />
          <span>
            <strong>{product.status === 'removed' ? 'Lý do gỡ:' : 'Lý do từ chối:'}</strong> {product.reason}
          </span>
        </p>
      )}
      <div className="col-span-full mt-3 flex items-center gap-2 border-t border-border pt-3 lg:contents">
        <p className="mr-auto lg:mr-0 lg:text-center">
          <Badge variant={badge}>{name}</Badge>
        </p>
        <div className="flex justify-end gap-2">
          <Buttons product={product} {...actions} />
        </div>
      </div>
    </li>
  );
}

function Facts({ product: { variants, complete, changed_at } }: { product: Product }) {
  return (
    <>
      {!complete ? 'Chưa điền đủ' : variants > 0 ? `${variants} phân loại` : 'Không phân loại'} ·{' '}
      <span className="whitespace-nowrap">Sửa {formatDateTime(changed_at)}</span>
    </>
  );
}

function Buttons({ product, onSend, onDelete }: { product: Product } & Actions) {
  const { id, status, complete } = product;
  const mayEdit = status === 'draft' || status === 'rejected';
  const open = status === 'rejected' ? 'Sửa để gửi lại' : mayEdit ? 'Sửa' : 'Xem';
  const label = (action: string) => `${action}: ${nameOf(product)}`;
  return (
    <>
      <Link className={buttonVariants({ variant: 'outline' })} href={`${FORM}?id=${id}`} aria-label={label(open)}>
        {open}
      </Link>
      {status === 'draft' && complete && (
        <Button variant="outline" onClick={onSend} aria-label={label('Gửi duyệt')}>
          Gửi duyệt
        </Button>
      )}
      {status !== 'removed' && (
        <Sheet>
          <SheetTrigger render={<Button variant="outline" size="icon" aria-label={label('Thao tác khác')} />}>
            <Ellipsis aria-hidden="true" />
          </SheetTrigger>
          <SheetContent title={nameOf(product)}>
            <div className="flex flex-col p-2">
              {mayEdit ? (
                <SheetClose className={menuItem} onClick={onDelete}>
                  <Trash2 aria-hidden="true" className="size-5" /> {status === 'draft' ? 'Xoá nháp' : 'Xoá sản phẩm'}
                </SheetClose>
              ) : (
                <Link className={menuItem} href={`${FORM}?id=${id}#gia`}>
                  <Tag aria-hidden="true" className="size-5" /> Đổi giá
                </Link>
              )}
            </div>
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

const menuItem = 'flex min-h-12 w-full items-center gap-3 rounded-box px-3 text-left hover:bg-accent';
