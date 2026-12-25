import { Link } from '@inertiajs/react';
import { CircleCheck } from 'lucide-react';
import { buttonVariants } from '../ui/button.tsx';
import { Sheet, SheetContent, SheetDescription } from '../ui/sheet.tsx';
import { FORM, LIST } from './products.ts';

/** After a product was sent for approval. Loaded when it is needed. */
export function ProductSent({
  name,
  open,
  onOpenChange,
}: {
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="Đã gửi duyệt">
        <div className="flex flex-col items-center gap-3 px-6 pt-6 pb-4 text-center">
          <CircleCheck aria-hidden="true" strokeWidth={1.5} className="size-14 text-good" />
          <SheetDescription>
            Sàn sẽ xem “{name}”. Kết quả hiện ở danh sách sản phẩm; nếu bị từ chối, bạn thấy lý do và sửa để gửi lại.
          </SheetDescription>
          <p className="text-small text-muted-foreground">Đây là bản xem thử nên không có gì được gửi đi.</p>
        </div>
        <div className="flex flex-col gap-2 p-3">
          <Link className={buttonVariants()} href={`${LIST}?tab=waiting`}>
            Về danh sách
          </Link>
          <Link className={buttonVariants({ variant: 'outline' })} href={FORM}>
            Thêm sản phẩm khác
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
