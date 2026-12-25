import { Link } from '@inertiajs/react';
import { ClipboardList, PackageOpen, Plus } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { matches } from '../../format.ts';
import { buttonVariants } from '../../ui/button.tsx';
import { focusOpenTab, ListPage } from '../ListPage.tsx';
import { Notice } from '../Notice.tsx';
import { LOAD_FAILED, useOnDemand } from '../on-demand.ts';
import { ORDERS } from '../orders.ts';
import { ProductCard } from '../ProductCard.tsx';
import { FORM, nameOf, type Product, type State, states } from '../products.ts';

const emptyTexts: Record<State, string> = {
  draft: 'Sản phẩm bạn lưu nháp sẽ nằm ở đây. Bạn viết tiếp lúc nào cũng được.',
  waiting: 'Sản phẩm đã gửi và đang chờ sàn duyệt sẽ nằm ở đây.',
  on_sale: 'Sản phẩm được duyệt sẽ nằm ở đây và người mua tìm thấy được.',
  rejected: 'Không có sản phẩm nào bị từ chối. Nếu có, bạn sẽ thấy lý do ngay trên sản phẩm.',
  removed: 'Không có sản phẩm nào bị sàn gỡ.',
};

const columns = [
  { name: 'Sản phẩm' },
  { name: 'Giá', className: 'w-44 text-right' },
  { name: 'Trạng thái', className: 'w-28' },
  { name: 'Sửa lần cuối', className: 'w-28' },
  { name: 'Thao tác', className: 'w-56 text-right' },
];

/** The design of ECM-36. The products are invented, and what happens to them here is gone after a reload. */
export default function ProductList({ products: sent }: { products: Product[] }) {
  const [products, setProducts] = useState(sent);
  const [notice, setNotice] = useState<ReactNode>(null);
  const [ProductMenu, loadMenu] = useOnDemand(async () => (await import('../ProductMenu.tsx')).ProductMenu);
  // The product stays while the sheet moves out.
  const [menu, setMenu] = useState<{ product: Product; open: boolean } | null>(null);

  const change = (next: Product[], message: ReactNode) => {
    setProducts(next);
    setNotice(message);
    focusOpenTab();
  };
  const send = (product: Product) =>
    change(
      products.map((other) => (other === product ? { ...product, status: 'waiting' } : other)),
      `Đã gửi duyệt “${product.name}”. Đây là bản xem thử nên không có gì được lưu.`,
    );
  const remove = (product: Product) =>
    change(
      products.filter((other) => other !== product),
      <div className="flex items-center justify-between gap-3">
        <span className="line-clamp-2">Đã xoá “{nameOf(product)}”</span>
        <button
          type="button"
          className="min-h-11 shrink-0 px-2 font-semibold underline"
          onClick={() => change(products, null)}
        >
          Hoàn tác
        </button>
      </div>,
    );
  const openMenu = (product: Product) => {
    setMenu({ product, open: true });
    loadMenu().catch(() => setNotice(LOAD_FAILED));
  };

  return (
    <>
      <ListPage
        title="Sản phẩm"
        other={{ href: ORDERS, name: 'Đơn hàng', icon: ClipboardList }}
        states={states}
        initial="on_sale"
        onTab={() => setNotice(null)}
        items={products}
        finds={(product, words) => matches(product.name, words)}
        search={{ label: 'Tìm sản phẩm theo tên', placeholder: 'Tìm theo tên sản phẩm' }}
        action={
          <Link href={FORM} className={buttonVariants({ className: 'w-full' })}>
            <Plus aria-hidden="true" /> Thêm sản phẩm
          </Link>
        }
        columns={() => columns}
        empty={{ icon: PackageOpen, texts: emptyTexts, noun: 'sản phẩm' }}
      >
        {(product) => (
          <ProductCard
            key={product.id}
            product={product}
            onSend={() => send(product)}
            onMore={() => openMenu(product)}
          />
        )}
      </ListPage>
      <Notice onClose={() => setNotice(null)}>{notice}</Notice>
      {ProductMenu && menu && (
        <ProductMenu
          product={menu.product}
          open={menu.open}
          onOpenChange={(open) => setMenu({ ...menu, open })}
          onDelete={() => remove(menu.product)}
        />
      )}
    </>
  );
}
