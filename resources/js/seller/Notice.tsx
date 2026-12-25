import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../ui/button.tsx';

/** A short message above the bottom bar, which on a desktop only the form has (`raised`). The element is always there, or a screen reader would miss the first message. */
export function Notice({ raised, children, onClose }: { raised?: boolean; children: ReactNode; onClose: () => void }) {
  return (
    <output
      className={`pointer-events-none fixed inset-x-3 bottom-25 z-30 flex justify-center lg:left-menu ${raised ? '' : 'lg:bottom-6'}`}
    >
      {children && (
        <div className="pointer-events-auto flex w-full max-w-128 items-center gap-1 rounded-box bg-foreground py-1 pr-1 pl-4 text-small text-background shadow-lg">
          <div className="min-w-0 flex-1 py-2">{children}</div>
          <Button
            variant="ghost"
            size="icon"
            className="hover:text-foreground"
            aria-label="Đóng thông báo"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      )}
    </output>
  );
}
