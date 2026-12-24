export type Status = 'on_sale' | 'sold_out';

export const statusTexts: Record<Status, string> = { on_sale: 'Đang bán', sold_out: 'Hết hàng' };

export function ProductStatus({ status }: { status: Status }) {
  const colors = status === 'on_sale' ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn';
  return <span className={`rounded-box px-2 text-small whitespace-nowrap ${colors}`}>{statusTexts[status]}</span>;
}
