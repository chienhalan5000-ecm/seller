import { type ReactNode, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../ui/button.tsx';
import { Sheet, SheetClose, SheetContent, SheetDescription } from '../ui/sheet.tsx';
import { FieldError } from './FormField.tsx';
import { type Action, cancelReasons } from './orders.ts';

type Props = {
  action: Action;
  id: string;
  /** For example: 3 món, thu hộ 480.000 ₫ */
  summary: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason?: string) => void;
};

/** Asks before something that cannot be taken back. Loaded with the first tap. */
export function OrderSheet({ action, id, summary, open, onOpenChange, onConfirm }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title={action === 'cancel' ? 'Huỷ đơn' : 'Giao kiện cho hãng'}>
        {action === 'cancel' ? (
          <Cancel id={id} onConfirm={onConfirm} />
        ) : (
          <>
            <div className="px-4 pt-4 pb-2">
              <p className="font-semibold">{id}</p>
              <p>{summary}</p>
              <SheetDescription className="mt-3 text-muted-foreground">
                Chỉ xác nhận khi hãng đã nhận kiện. Sau bước này, cả shop và người mua đều không huỷ đơn được nữa.
              </SheetDescription>
            </div>
            <Buttons>
              <SheetClose render={<Button variant="outline">Chưa giao</Button>} />
              <Button onClick={() => onConfirm()}>Đã giao cho hãng</Button>
            </Buttons>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Cancel({ id, onConfirm }: { id: string; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const error = checked && !reason ? 'Chọn lý do huỷ' : undefined;
  return (
    <form
      noValidate
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (reason) {
          onConfirm(reason);
        } else {
          flushSync(() => setChecked(true)); // the error has to be there when the field gets the focus
          first.current?.focus();
        }
      }}
    >
      <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-4 pb-2">
        <p className="font-semibold">{id}</p>
        <SheetDescription className="text-muted-foreground">
          Người mua sẽ thấy lý do này. Hàng trở lại kho và sàn không thu hoa hồng. Đơn đã huỷ thì không mở lại được.
        </SheetDescription>
        <fieldset className="mt-3 min-w-0">
          <legend className="font-semibold">Lý do huỷ</legend>
          {cancelReasons.map((text, i) => (
            <label
              key={text}
              className="flex min-h-12 items-center gap-3 border-b border-border py-1 last-of-type:border-0"
            >
              <input
                ref={i === 0 ? first : undefined}
                type="radio"
                name="reason"
                className="size-5 shrink-0 accent-primary"
                checked={reason === text}
                aria-describedby={error && 'reason-error'}
                onChange={() => setReason(text)}
              />
              {text}
            </label>
          ))}
          <FieldError id="reason" error={error} />
        </fieldset>
      </div>
      <Buttons>
        <SheetClose render={<Button variant="outline">Giữ đơn</Button>} />
        <Button type="submit">Huỷ đơn</Button>
      </Buttons>
    </form>
  );
}

function Buttons({ children }: { children: ReactNode }) {
  return <div className="flex gap-2 border-t border-border p-3 *:flex-1">{children}</div>;
}
