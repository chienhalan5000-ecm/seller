// From shadcn/ui, style base-nova, cut down to what is used: our tokens, 44 px high, no dark theme.
import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';

/** Also for links: `<Link className={buttonVariants()}>`. */
export const buttonVariants = cva(
  'inline-flex min-h-11 shrink-0 touch-manipulation items-center justify-center gap-2 rounded-box border font-semibold whitespace-nowrap select-none disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground hover:bg-brand-dark',
        outline: 'border-input bg-background hover:bg-accent',
        ghost: 'border-transparent hover:bg-accent',
      },
      size: {
        default: 'px-4',
        icon: 'w-11',
        // Inside a table 36 px are enough for a pointer. The margin keeps the headings that stay in view off a focused one.
        row: 'px-4 lg:min-h-9 lg:scroll-my-28 lg:px-3 lg:text-small',
        rowIcon: 'w-11 lg:min-h-9 lg:w-9 lg:scroll-my-28',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

/** Classes are joined, not merged: `className` is for layout, it cannot replace a class of a variant. */
export function Button({
  className,
  variant,
  size,
  ...props
}: Omit<ButtonPrimitive.Props, 'className'> & VariantProps<typeof buttonVariants> & { className?: string }) {
  return <ButtonPrimitive data-slot="button" className={buttonVariants({ variant, size, className })} {...props} />;
}
