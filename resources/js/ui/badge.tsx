// From shadcn/ui, style base-nova, cut down to what is used: our tokens, 44 px high, no dark theme.
import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';

const badgeVariants = cva(
  'inline-flex items-center rounded-box px-2 py-0.5 text-tiny font-semibold whitespace-nowrap',
  {
    variants: {
      variant: {
        plain: 'bg-accent text-muted-foreground',
        good: 'bg-good-soft text-good',
        warn: 'bg-warn-soft text-warn',
        bad: 'bg-bad-soft text-bad',
      },
    },
  },
);

export function Badge({ variant, children }: Required<VariantProps<typeof badgeVariants>> & { children: ReactNode }) {
  return <span className={badgeVariants({ variant })}>{children}</span>;
}
