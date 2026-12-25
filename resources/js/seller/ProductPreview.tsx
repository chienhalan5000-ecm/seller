import { ImagePlus } from 'lucide-react';
import { formatMoney } from '../format.ts';
import { type Category, categoryOf, type Draft, lowestPrice } from './draft.ts';

/** The card of the product in the search of storefront-web, as far as the form knows it. It follows the input. */
export function ProductPreview({ draft, categories }: { draft: Draft; categories: Category[] }) {
  const picture = categoryOf(categories, draft.categoryId)?.child.picture;
  const lowest = lowestPrice(draft);
  const name = draft.name.trim();
  return (
    <section aria-labelledby="preview-title" className="max-lg:hidden">
      <div className="sticky top-20">
        <h2 id="preview-title" className="font-semibold">
          Người mua nhìn thấy
        </h2>
        <div className="mt-2 overflow-hidden rounded-box border border-border bg-background">
          {picture ? (
            <img src={picture} alt="" className="aspect-square w-full" />
          ) : (
            <div className="flex aspect-square flex-col items-center justify-center gap-2 border-b border-border text-small text-muted-foreground">
              <ImagePlus aria-hidden="true" strokeWidth={1.25} className="size-12" /> Chưa có ảnh
            </div>
          )}
          <div className="p-3">
            <p
              className={`line-clamp-2 min-h-[2.8rem] text-small wrap-break-word ${name ? '' : 'text-muted-foreground'}`}
            >
              {name || 'Tên sản phẩm'}
            </p>
            <p className={`mt-1 ${lowest ? 'font-bold text-primary' : 'text-muted-foreground'}`}>
              {lowest?.from && <span className="text-small font-normal">từ </span>}
              {lowest ? formatMoney(lowest.price, 'VND') : 'Chưa có giá'}
            </p>
          </div>
        </div>
        <p className="mt-2 text-small text-muted-foreground">
          Thẻ ở trang tìm kiếm. Đánh giá, số đã bán và nơi bán sẽ hiện thêm khi sản phẩm lên sàn.
        </p>
      </div>
    </section>
  );
}
