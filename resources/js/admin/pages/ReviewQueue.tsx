import { Head } from '@inertiajs/react';
import { formatDateTime } from '../../format.ts';

type Product = { id: number; name: string; shop_name: string; submitted_at: string };

/** A sample page. Replaced in ECM-7. */
export default function ReviewQueue({ products }: { products: Product[] }) {
  return (
    <>
      <Head title="Sản phẩm chờ duyệt" />
      <h1 className="text-title font-semibold">Sản phẩm chờ duyệt</h1>
      <p className="mt-1 text-muted">Trang mẫu với dữ liệu giả.</p>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {products.map(({ id, name, shop_name, submitted_at }) => (
          <li key={id} className="py-3">
            <p className="font-semibold">{name}</p>
            <p className="text-small text-muted">
              {shop_name}, gửi lúc {formatDateTime(submitted_at)}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
