import { Link } from '@inertiajs/react';
import { Tag, Trash2 } from 'lucide-react';
import { Sheet, SheetClose, SheetContent } from '../ui/sheet.tsx';
import { FORM, nameOf, type Product } from './products.ts';

/** What is behind "…" on a card. Loaded with the first tap. */
export function ProductMenu({
  product,
  open,
  onOpenChange,
  onDelete,
}: {
  product: Product;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
}) {
  const { id, status } = product;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title={nameOf(product)}>
        <div className="flex flex-col p-2">
          {status === 'draft' || status === 'rejected' ? (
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
  );
}

const menuItem = 'flex min-h-12 w-full items-center gap-3 rounded-box px-3 text-left hover:bg-accent';
