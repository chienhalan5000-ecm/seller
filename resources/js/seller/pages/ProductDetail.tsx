import { Head, Link } from '@inertiajs/react';
import { formatMoney } from '../../format.ts';
import { ProductStatus, type Status } from '../ProductStatus.tsx';

type Product = {
  id: number;
  name: string;
  price: number;
  currency: string;
  stock: number;
  status: Status;
  description: string;
};

/** A sample page, the target of a visit without a new document. Replaced in ECM-6. */
export default function ProductDetail({ product }: { product: Product }) {
  return (
    <>
      <Head title={product.name} />
      <Link className="link" href="/">
        Về danh sách
      </Link>
      <h1 className="mt-4 text-title font-semibold">{product.name}</h1>
      <p className="mt-1">{product.description}</p>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="text-muted">Giá</dt>
        <dd>{formatMoney(product.price, product.currency)}</dd>
        <dt className="text-muted">Tồn kho</dt>
        <dd>{product.stock}</dd>
        <dt className="text-muted">Trạng thái</dt>
        <dd>
          <ProductStatus status={product.status} />
        </dd>
      </dl>
    </>
  );
}
