// From shadcn/ui, style base-nova, cut down to what is used: our tokens, 44 px high, no dark theme.
import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { cx } from 'class-variance-authority';
import { X } from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { Button } from './button.tsx';

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;
export const SheetDescription = SheetPrimitive.Description;

/** Comes from the bottom on a phone and stands in the middle of a larger screen. `tall` keeps its height while the content changes. */
export function SheetContent({ title, tall, children }: { title: ReactNode; tall?: boolean; children: ReactNode }) {
  // Not the first field: that would open the keyboard of a phone over the sheet.
  const popup = useRef<HTMLDivElement>(null);
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Backdrop className="fixed inset-0 z-40 bg-foreground/50 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <SheetPrimitive.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
        <SheetPrimitive.Popup
          ref={popup}
          initialFocus={popup}
          data-slot="sheet-content"
          className={cx(
            'flex w-full flex-col overflow-hidden rounded-t-box bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground outline-none sm:max-w-128 sm:rounded-box',
            'transition duration-200 ease-out data-ending-style:translate-y-full data-starting-style:translate-y-full motion-reduce:transition-none sm:data-ending-style:translate-y-4 sm:data-ending-style:opacity-0 sm:data-starting-style:translate-y-4 sm:data-starting-style:opacity-0',
            tall ? 'h-[calc(100dvh-1.5rem)] sm:h-152 sm:max-h-full' : 'max-h-[85dvh]',
          )}
        >
          <div className="flex items-center gap-2 border-b border-border py-1 pr-1 pl-4">
            <SheetPrimitive.Title className="min-w-0 flex-1 truncate font-semibold">{title}</SheetPrimitive.Title>
            <SheetPrimitive.Close render={<Button variant="ghost" size="icon" aria-label="Đóng" />}>
              <X aria-hidden="true" />
            </SheetPrimitive.Close>
          </div>
          {children}
        </SheetPrimitive.Popup>
      </SheetPrimitive.Viewport>
    </SheetPrimitive.Portal>
  );
}
