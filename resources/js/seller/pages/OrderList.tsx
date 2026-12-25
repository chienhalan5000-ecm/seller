import { ClipboardList, Package } from 'lucide-react';
import { formatDateTime } from '../../format.ts';
import { ListPage } from '../ListPage.tsx';
import { type Order, OrderCard } from '../OrderCard.tsx';
import { current, finds, type State, states } from '../orders.ts';
import { LIST } from '../products.ts';

const emptyTexts: Record<State, string> = {
  waiting: 'Không có đơn nào chờ giao. Đơn mới sẽ nằm ở đây, đơn gần hết hạn đứng đầu.',
  shipping: 'Đơn hãng đã lấy và đang giao sẽ nằm ở đây.',
  delivered: 'Đơn giao xong sẽ nằm ở đây.',
  failed: 'Không có đơn nào giao không thành. Nếu có, bạn sẽ thấy lý do ngay trên đơn.',
  cancelled: 'Không có đơn nào bị huỷ.',
};

const justChanged = (order: Order) => Number(order.changed_at === null);

/** The design of ECM-44. The server sends the most urgent first; what was changed a moment ago comes before the rest. */
export default function OrderList({ orders, now }: { orders: Order[]; now: string }) {
  return (
    <ListPage
      title="Đơn hàng"
      other={{ href: LIST, name: 'Sản phẩm', icon: Package }}
      states={states}
      initial="waiting"
      items={orders.map(current).toSorted((a, b) => justChanged(b) - justChanged(a))}
      finds={finds}
      search={{ label: 'Tìm đơn theo mã đơn hoặc tên người nhận', placeholder: 'Mã đơn hoặc tên người nhận' }}
      empty={{ icon: ClipboardList, texts: emptyTexts, noun: 'đơn hàng' }}
      footnote={`Hạn giao tính tại ${formatDateTime(now)}.`}
    >
      {(order) => <OrderCard key={order.id} order={order} />}
    </ListPage>
  );
}
