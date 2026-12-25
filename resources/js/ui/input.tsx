// From shadcn/ui, style base-nova, cut down to what is used: our tokens, 44 px high, no dark theme.
import { cva } from 'class-variance-authority';
import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';

// 16 px, because Safari on a phone zooms into a field with smaller text.
const field = cva(
  'w-full min-w-0 scroll-my-40 rounded-box border border-input bg-background px-3 text-body outline-offset-0 placeholder:text-muted-foreground disabled:border-border disabled:bg-accent disabled:opacity-100 aria-invalid:border-destructive aria-invalid:bg-bad-soft',
);

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input data-slot="input" className={field({ className: `min-h-11 ${className ?? ''}` })} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={field({ className: `field-sizing-content min-h-32 py-2 ${className ?? ''}` })}
      {...props}
    />
  );
}

/** The list of the device, which is the best one on a phone. */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select
        data-slot="native-select"
        className={field({ className: `min-h-11 appearance-none pr-10 ${className ?? ''}` })}
        {...props}
      />
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}
