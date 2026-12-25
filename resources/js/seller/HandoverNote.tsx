import { CircleAlert, Clock } from 'lucide-react';
import { formatDay } from '../format.ts';
import type { Handover } from './orders.ts';

const looks = {
  late: { box: 'rounded-box bg-bad-soft px-3 py-2', icon: 'text-bad' },
  soon: { box: 'rounded-box bg-warn-soft px-3 py-2', icon: 'text-warn' },
  on_time: { box: '', icon: 'text-muted-foreground' },
};

/** Until when a waiting parcel has to be with the carrier, and what happens otherwise. Colour is never the only sign. */
export function HandoverNote({ urgency, deadline, cancelled_after }: Handover) {
  if (!urgency || !deadline || !cancelled_after) return null;
  const { box, icon } = looks[urgency];
  const Icon = urgency === 'late' ? CircleAlert : Clock;
  return (
    <p className={`flex gap-2 text-small ${box}`}>
      <Icon aria-hidden="true" className={`mt-0.5 size-4.5 shrink-0 ${icon}`} />
      <span>
        {urgency === 'late' && (
          <>
            <strong>Đã trễ hạn {formatDay(deadline)}.</strong> Đơn tự huỷ khi hết {formatDay(cancelled_after)}.
          </>
        )}
        {urgency === 'soon' && (
          <>
            <strong>Sắp trễ.</strong> Giao cho hãng trong hôm nay, {formatDay(deadline)}.
          </>
        )}
        {urgency === 'on_time' && <>Giao cho hãng chậm nhất {formatDay(deadline)}.</>}
      </span>
    </p>
  );
}
