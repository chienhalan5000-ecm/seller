import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { formatMoney } from '../../format.ts';
import { ProductStatus, type Status, statusTexts } from '../ProductStatus.tsx';

type Product = { id: number; name: string; price: number; currency: string; stock: number; status: Status };

/** A sample page: a list that filters in the browser. Replaced in ECM-6. */
export default function Products({ products }: { products: Product[] }) {
  const [filter, setFilter] = useState<Status | ''>('');
  const shown = products.filter((product) => !filter || product.status === filter);

  return (
    <>
      <Head title="Sản phẩm" />
      <h1 className="text-title font-semibold">Sản phẩm</h1>
      <p className="mt-1 text-muted">Trang mẫu với dữ liệu giả.</p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label htmlFor="status">Trạng thái</label>
        <select
          id="status"
          className="min-h-11 rounded-box border border-muted bg-page px-3"
          value={filter}
          onChange={(event) => setFilter(event.target.value as Status | '')}
        >
          <option value="">Tất cả</option>
          {Object.entries(statusTexts).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <output className="text-muted">{shown.length} sản phẩm</output>
      </div>

      <table className="mt-4 w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-line text-small text-muted">
            <th scope="col" className="py-2 pr-3 font-semibold">
              Tên
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">
              Giá
            </th>
            <th scope="col" className="py-2 font-semibold">
              Trạng thái
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map(({ id, name, price, currency, status }) => (
            <tr key={id} className="border-b border-line">
              <td className="py-3 pr-3">
                <Link className="link" href={`/san-pham/${id}`}>
                  {name}
                </Link>
              </td>
              <td className="py-3 pr-3 text-right whitespace-nowrap">{formatMoney(price, currency)}</td>
              <td className="py-3">
                <ProductStatus status={status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
