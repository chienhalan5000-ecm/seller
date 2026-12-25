import { Link, usePage } from '@inertiajs/react';
import { ClipboardList, Package } from 'lucide-react';
import { ORDERS, stillWaiting } from './orders.ts';
import { LIST } from './products.ts';

const entries = [
  { href: LIST, name: 'Sản phẩm', icon: Package },
  { href: ORDERS, name: 'Đơn hàng', icon: ClipboardList },
];

/** The way around on a desktop, narrow below 1280 px. A phone has a link at the top of both lists instead. */
export function Menu() {
  const { url, props } = usePage<{ shop: { name: string; waiting: number } }>();
  const path = url.split(/[?#]/)[0]!;
  const waiting = stillWaiting(props.shop.waiting);
  return (
    <nav
      aria-label="Kênh người bán"
      className="fixed inset-y-0 left-0 z-20 w-menu overflow-y-auto border-r border-border bg-background max-lg:hidden"
    >
      <div className="border-b border-border px-1 py-4 text-small max-xl:text-center xl:px-5">
        <p className="font-semibold text-primary xl:text-body">Kênh người bán</p>
        <p className="mt-1 text-muted-foreground">{props.shop.name}</p>
      </div>
      <ul className="flex flex-col gap-1 p-1 xl:p-2">
        {entries.map(({ href, name, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={path === href ? 'page' : path.startsWith(`${href}/`) ? 'true' : undefined}
              className="relative flex min-h-11 items-center gap-x-3 rounded-box -outline-offset-3 hover:bg-accent aria-[current]:bg-accent aria-[current]:font-semibold aria-[current]:text-primary max-xl:flex-col max-xl:py-2 max-xl:text-center max-xl:text-small xl:px-3"
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" /> {name}
              {href === ORDERS && waiting > 0 && (
                <span className="min-w-6 rounded-box bg-warn-soft px-1.5 text-center text-tiny font-semibold text-warn max-xl:absolute max-xl:top-1 max-xl:right-0.5 xl:ml-auto">
                  {waiting}
                  <span className="sr-only"> đơn chờ giao hãng</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
