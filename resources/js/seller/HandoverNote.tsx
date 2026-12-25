import { CircleAlert, Clock } from 'lucide-react';
import { formatDay } from '../format.ts';
import type { Handover } from './orders.ts';

const looks = {
  late: { box: 'rounded-box bg-bad-soft px-3 py-2', icon: 'text-bad' },
  soon: { box: 'rounded-box bg-warn-soft px-3 py-2', icon: 'text-warn' },
  on_time: { box: '', icon: 'text-muted-foreground' },
};

/** On the card of an order. */
export function HandoverNote(handover: Handover) {
  if (!handover.urgency) return null;
  const { box, icon } = looks[handover.urgency];
  const Icon = handover.urgency === 'late' ? CircleAlert : Clock;
  return (
    <p className={`flex gap-2 text-small ${box}`}>
      <Icon aria-hidden="true" className={`mt-0.5 size-4.5 shrink-0 ${icon}`} />
      <span>
        <HandoverText {...handover} />
      </span>
    </p>
  );
}

/** Until when a waiting parcel has to be with the carrier, and what happens otherwise. Colour is never the only sign. */
export function HandoverText({ urgency, deadline, cancelled_after }: Handover) {
  if (!deadline || !cancelled_after) return null;
  if (urgency === 'late') {
    return (
      <>
        <strong>
          Đã trễ hạn <Day at={deadline} />.
        </strong>{' '}
        Đơn tự huỷ khi hết <Day at={cancelled_after} />.
      </>
    );
  }
  if (urgency === 'soon') {
    return (
      <>
        <strong>Sắp trễ.</strong> Giao cho hãng trong hôm nay, <Day at={deadline} />.
      </>
    );
  }
  return (
    <>
      Giao cho hãng chậm nhất <Day at={deadline} />.
    </>
  );
}

function Day({ at }: { at: string }) {
  return <span className="whitespace-nowrap">{formatDay(at)}</span>;
}
