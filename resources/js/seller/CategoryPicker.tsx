import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { type Category, categoryOf } from './draft.ts';
import { useOnDemand } from './on-demand.ts';

export type CategoryProps = { categories: Category[]; value: string; onChange: (id: string) => void };

export function CategoryPicker({
  id,
  invalid,
  describedBy,
  onLoadFailed,
  ...props
}: CategoryProps & {
  id: string;
  invalid: boolean;
  describedBy: string | undefined;
  onLoadFailed: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [CategorySheet, load] = useOnDemand(async () => (await import('./CategorySheet.tsx')).CategorySheet);
  const chosen = categoryOf(props.categories, props.value);
  return (
    <>
      <button
        type="button"
        id={id}
        aria-haspopup="dialog"
        aria-labelledby={`${id}-label ${id}`}
        aria-describedby={describedBy}
        className={`flex min-h-11 w-full scroll-my-40 items-center justify-between gap-2 rounded-box border px-3 py-1.5 text-left outline-offset-0 disabled:border-border disabled:bg-accent ${invalid ? 'border-destructive bg-bad-soft' : 'border-input bg-background'}`}
        onClick={() => {
          setOpen(true);
          load().catch(onLoadFailed);
        }}
      >
        {chosen ? (
          <span>
            {chosen.parent.name} › <strong>{chosen.child.name}</strong>
          </span>
        ) : (
          <span className="text-muted-foreground">Chọn ngành hàng</span>
        )}
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      </button>
      {CategorySheet && <CategorySheet {...props} open={open} onOpenChange={setOpen} />}
    </>
  );
}
