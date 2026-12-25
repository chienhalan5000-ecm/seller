import { Head, Link, router, usePage } from '@inertiajs/react';
import { type LucideIcon, Search } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.tsx';
import { Menu } from './Menu.tsx';
import { headCell, useTable } from './table.ts';

type Props<State extends string, Item extends { status: State }> = {
  title: string;
  /** The way to the other list on a phone. */
  other: { href: string; name: string; icon: LucideIcon };
  states: Record<State, { name: string }>;
  /** The open tab when the address names none. */
  initial: NoInfer<State>;
  onTab?: () => void;
  items: Item[];
  finds: (item: Item, words: string) => boolean;
  search: { label: string; placeholder: string };
  /** The headings of the table, with their widths. */
  columns: (state: State) => { name: string; className?: string }[];
  /** The main action, at the bottom of a phone. */
  action?: ReactNode;
  empty: { icon: LucideIcon; texts: Record<State, string>; noun: string };
  footnote?: string;
  /** The row of one item, a card on a phone. */
  children: (item: Item) => ReactNode;
};

/** What the list of products and the list of orders share: title, search, and a tab for each state. */
export function ListPage<State extends string, Item extends { status: State }>(props: Props<State, Item>) {
  const { title, other, states, items, search, action, empty } = props;
  const allStates = Object.keys(states) as State[];
  const roles = useTable();
  const address = new URL(usePage().url, window.location.origin);
  const wanted = address.searchParams.get('tab') as State;
  const tab = allStates.includes(wanted) ? wanted : props.initial;
  const [words, setWords] = useState('');

  // In the address, so that going back ends on the same tab.
  const openTab = (state: State) => {
    props.onTab?.();
    address.searchParams.set('tab', state);
    router.replace({ url: address.pathname + address.search, preserveState: true, preserveScroll: true });
  };
  const found = items.filter((item) => props.finds(item, words));
  const newShop = address.searchParams.has('shop');
  const noun = empty.noun;

  return (
    <div data-full-width className={`min-h-dvh bg-accent lg:pb-4 lg:pl-menu ${action ? 'pb-28' : 'pb-4'}`}>
      <Head title={title} />
      <Menu />
      <Tabs value={tab} onValueChange={(state: State) => openTab(state)}>
        <div className="border-b border-border bg-background lg:border-0">
          <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-6 gap-y-1 px-3 pt-1 pb-1 lg:max-w-wide lg:px-6 lg:pt-3">
            <h1 className="text-title font-semibold">{title}</h1>
            <Link
              href={other.href}
              className="-mr-1 ml-auto flex min-h-11 items-center gap-2 px-1 font-semibold text-primary hover:text-brand-dark lg:hidden"
            >
              <other.icon aria-hidden="true" className="size-5" /> {other.name}
            </Link>
            <search className="relative w-full lg:ml-auto lg:w-96">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                enterKeyHint="search"
                aria-label={search.label}
                placeholder={search.placeholder}
                className="pl-10"
                value={words}
                onChange={(event) => setWords(event.target.value)}
              />
            </search>
            {action && <div className="bottom-bar lg:static lg:border-0 lg:p-0">{action}</div>}
          </div>
        </div>
        <div className="sticky top-0 z-10 border-b border-border bg-background">
          <div className="mx-auto max-w-page lg:max-w-wide lg:px-2">
            <TabsList label="Trạng thái">
              {allStates.map((state) => (
                <TabsTrigger key={state} value={state}>
                  {states[state].name}{' '}
                  <span className="text-small">({found.filter(({ status }) => status === state).length})</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </div>
        {allStates.map((state) => {
          const shown = found.filter(({ status }) => status === state);
          return (
            <TabsContent
              key={state}
              value={state}
              className="mx-auto max-w-page p-2 outline-offset-0 data-ending-style:hidden lg:max-w-wide lg:px-6 lg:py-4"
            >
              {shown.length > 0 ? (
                <table
                  {...roles.table}
                  aria-label={roles.wide ? `${title}: ${states[state].name}` : undefined}
                  className="w-full border-border max-lg:block lg:table-fixed lg:border-separate lg:border-spacing-0 lg:rounded-box lg:border lg:bg-background"
                >
                  <thead className="max-lg:hidden">
                    <tr>
                      {props.columns(state).map(({ name, className }) => (
                        <th
                          key={name}
                          scope="col"
                          className={`sticky top-12.25 z-1 bg-background shadow-[0_1px_var(--color-border)] first:rounded-tl-box last:rounded-tr-box ${headCell} ${className ?? ''}`}
                        >
                          {name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody {...roles.body} className="max-lg:flex max-lg:flex-col max-lg:gap-2">
                    {shown.map((item) => props.children(item))}
                  </tbody>
                </table>
              ) : (
                <div className="flex flex-col items-center gap-3 px-6 py-16 text-center text-balance text-muted-foreground lg:rounded-box lg:border lg:border-border lg:bg-background lg:py-24">
                  <empty.icon aria-hidden="true" strokeWidth={1.25} className="size-16" />
                  {words.trim() ? (
                    <>
                      <p>
                        Không có {noun} nào khớp “{words.trim()}” ở trạng thái này. Số bên cạnh từng trạng thái cho biết
                        nơi có kết quả.
                      </p>
                      <Button variant="outline" className="text-foreground" onClick={() => setWords('')}>
                        Xoá tìm kiếm
                      </Button>
                    </>
                  ) : (
                    empty.texts[state]
                  )}
                </div>
              )}
            </TabsContent>
          );
        })}
      </Tabs>
      <p className="px-3 py-4 text-center text-small text-balance text-muted-foreground">
        Bản xem thử thiết kế, dữ liệu giả. {props.footnote}{' '}
        <a className="link inline-block py-3" href={newShop ? address.pathname : `${address.pathname}?shop=moi`}>
          {newShop ? `Xem shop có ${noun}` : `Xem shop chưa có ${noun}`}
        </a>
      </p>
    </div>
  );
}

/** For after a change: the button that was pressed goes away with its card, so the focus moves to the open tab. */
export function focusOpenTab() {
  document.querySelector<HTMLElement>('[role=tab][data-active]')?.focus({ preventScroll: true });
}
