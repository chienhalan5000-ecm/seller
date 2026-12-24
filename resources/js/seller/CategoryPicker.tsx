import { Check, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { matches } from '../format.ts';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';
import { Sheet, SheetContent, SheetTrigger } from '../ui/sheet.tsx';
import { type Category, categoryOf } from './draft.ts';

type Props = { categories: Category[]; value: string; onChange: (id: string) => void };

export function CategoryPicker({
  id,
  invalid,
  describedBy,
  ...props
}: Props & { id: string; invalid: boolean; describedBy: string | undefined }) {
  const [open, setOpen] = useState(false);
  const chosen = categoryOf(props.categories, props.value);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        id={id}
        aria-labelledby={`${id}-label ${id}`}
        aria-describedby={describedBy}
        className={`flex min-h-11 w-full scroll-my-40 items-center justify-between gap-2 rounded-box border px-3 py-1.5 text-left outline-offset-0 disabled:border-border disabled:bg-accent ${invalid ? 'border-destructive bg-bad-soft' : 'border-input bg-background'}`}
      >
        {chosen ? (
          <span>
            {chosen.parent.name} › <strong>{chosen.child.name}</strong>
          </span>
        ) : (
          <span className="text-muted-foreground">Chọn ngành hàng</span>
        )}
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      </SheetTrigger>
      <SheetContent title="Chọn ngành hàng" tall>
        <Choice
          {...props}
          onChange={(category) => {
            props.onChange(category);
            setOpen(false);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

/** Two levels, one after the other; a search shows the second level of all at once. */
function Choice({ categories, value, onChange }: Props) {
  const [words, setWords] = useState('');
  const [parentId, setParentId] = useState(categoryOf(categories, value)?.parent.id);
  const list = useRef<HTMLUListElement>(null);
  const parent = categories.find(({ id }) => id === parentId);

  // The pressed row is gone, so the focus moves to the new list. Not at the start: the sheet has the focus then.
  const openLevel = (id: string | undefined) => {
    setParentId(id);
    list.current?.focus();
    list.current?.scrollTo(0, 0);
  };

  const searched = words.trim() !== '';
  const child = ({ id, name }: { id: string; name: string }, from?: string) => (
    <Row key={id} chosen={id === value} onClick={() => onChange(id)}>
      <span className="min-w-0 flex-1">
        {name}
        {from && <span className="block text-small text-muted-foreground">{from}</span>}
      </span>
      {id === value && <Check aria-hidden="true" className="size-5 shrink-0 text-primary" />}
    </Row>
  );
  const found = categories.flatMap((category) =>
    category.children
      .filter(({ name }) => matches(`${category.name} ${name}`, words))
      .map((match) => child(match, category.name)),
  );

  return (
    <>
      <div className="relative m-3">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          enterKeyHint="search"
          aria-label="Tìm ngành hàng"
          placeholder="Ví dụ: áo thun, tai nghe"
          className="pl-10"
          value={words}
          onChange={(event) => {
            setWords(event.target.value);
            list.current?.scrollTo(0, 0);
          }}
        />
      </div>
      {!searched && parent && (
        <Button variant="ghost" className="mx-1 self-start" onClick={() => openLevel(undefined)}>
          <ChevronLeft aria-hidden="true" /> Tất cả ngành hàng
        </Button>
      )}
      <ul
        ref={list}
        aria-label={searched ? 'Kết quả tìm' : (parent?.name ?? 'Tất cả ngành hàng')}
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-border pb-4 outline-none"
      >
        {!searched && parent && (
          <li className="px-4 pt-4 pb-1 text-small font-semibold text-muted-foreground">{parent.name}</li>
        )}
        {searched
          ? found
          : parent
            ? parent.children.map((category) => child(category))
            : categories.map(({ id, name }) => (
                <Row key={id} onClick={() => openLevel(id)}>
                  <span className="flex-1">{name}</span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                </Row>
              ))}
        {searched && found.length === 0 && (
          <li className="px-6 py-12 text-center text-muted-foreground">
            Không có ngành hàng nào khớp “{words.trim()}”. Hãy thử một từ ngắn hơn.
          </li>
        )}
      </ul>
    </>
  );
}

function Row({ chosen, onClick, children }: { chosen?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button
        type="button"
        aria-current={chosen ? 'true' : undefined}
        className="flex min-h-13 w-full items-center gap-3 border-b border-border px-4 py-2 text-left -outline-offset-3 hover:bg-accent aria-current:font-semibold"
        onClick={onClick}
      >
        {children}
      </button>
    </li>
  );
}
