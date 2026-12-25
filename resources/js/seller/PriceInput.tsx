import { type ComponentProps, useLayoutEffect, useRef } from 'react';
import { Input } from '../ui/input.tsx';
import { priceText, typePrice } from './draft.ts';

/** Whole VND. Shows dots while the user types and opens the keyboard with digits. */
export function PriceInput({
  price,
  onPrice,
  className,
  ...props
}: { price: number | undefined; onPrice: (price: number | undefined) => void } & ComponentProps<'input'>) {
  const input = useRef<HTMLInputElement>(null);
  const cursor = useRef<number | null>(null);
  // React writes the text with dots and the cursor jumps to the end, so it is put back.
  useLayoutEffect(() => {
    if (cursor.current !== null) input.current?.setSelectionRange(cursor.current, cursor.current);
    cursor.current = null;
  });
  return (
    <div className="relative">
      <Input
        ref={input}
        inputMode="numeric"
        autoComplete="off"
        placeholder="0"
        className={`pr-9 text-right ${className ?? ''}`}
        value={priceText(price)}
        onChange={({ target }) => {
          const next = typePrice(target.value, target.selectionStart ?? target.value.length);
          cursor.current = next.cursor;
          onPrice(next.price);
        }}
        {...props}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground"
      >
        ₫
      </span>
    </div>
  );
}
