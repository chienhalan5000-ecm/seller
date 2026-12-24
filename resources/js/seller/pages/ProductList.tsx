import { Head, Link, router, usePage } from '@inertiajs/react';
import { PackageOpen, Plus, Search } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { matches } from '../../format.ts';
import { Button, buttonVariants } from '../../ui/button.tsx';
import { Input } from '../../ui/input.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../ui/tabs.tsx';
import { Notice } from '../Notice.tsx';
import { FORM, nameOf, type Product, ProductCard, type State, states } from '../ProductCard.tsx';

const allStates = Object.keys(states) as State[];

const emptyTexts: Record<State, string> = {
  draft: 'Sản phẩm bạn lưu nháp sẽ nằm ở đây. Bạn viết tiếp lúc nào cũng được.',
  waiting: 'Sản phẩm đã gửi và đang chờ sàn duyệt sẽ nằm ở đây.',
  on_sale: 'Sản phẩm được duyệt sẽ nằm ở đây và người mua tìm thấy được.',
  rejected: 'Không có sản phẩm nào bị từ chối. Nếu có, bạn sẽ thấy lý do ngay trên sản phẩm.',
  removed: 'Không có sản phẩm nào bị sàn gỡ.',
};

/** The design of ECM-36. The products are invented, and what happens to them here is gone after a reload. */
export default function ProductList({ products: sent }: { products: Product[] }) {
  const address = new URL(usePage().url, window.location.origin);
  const wanted = address.searchParams.get('tab') as State;
  const tab = allStates.includes(wanted) ? wanted : 'on_sale';
  const [products, setProducts] = useState(sent);
  const [words, setWords] = useState('');
  const [notice, setNotice] = useState<ReactNode>(null);
  const page = useRef<HTMLDivElement>(null);

  // In the address, so that going back from the form ends on the same tab.
  const openTab = (state: State) => {
    setNotice(null);
    address.searchParams.set('tab', state);
    router.replace({ url: address.pathname + address.search, preserveState: true, preserveScroll: true });
  };
  const found = products.filter((product) => matches(product.name, words));
  // The button that was pressed goes away with its product, so the focus moves to the open tab.
  const change = (next: Product[], message: ReactNode) => {
    setProducts(next);
    setNotice(message);
    page.current?.querySelector<HTMLElement>('[role=tab][data-active]')?.focus({ preventScroll: true });
  };
  const send = (product: Product) =>
    change(
      products.map((other) => (other === product ? { ...product, status: 'waiting' } : other)),
      `Đã gửi duyệt “${product.name}”. Đây là bản xem thử nên không có gì được lưu.`,
    );
  const remove = (product: Product) =>
    change(
      products.filter((other) => other !== product),
      <div className="flex items-center justify-between gap-3">
        <span className="line-clamp-2">Đã xoá “{nameOf(product)}”</span>
        <button
          type="button"
          className="min-h-11 shrink-0 px-2 font-semibold underline"
          onClick={() => change(products, null)}
        >
          Hoàn tác
        </button>
      </div>,
    );

  return (
    <div data-full-width ref={page} className="min-h-dvh bg-accent pb-28 lg:pb-12">
      <Head title="Sản phẩm" />
      <Tabs value={tab} onValueChange={(state: State) => openTab(state)}>
        <div className="border-b border-border bg-background lg:border-0">
          <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-6 gap-y-2 px-3 pt-3 pb-1 lg:px-5 lg:pt-8">
            <h1 className="text-title font-semibold">Sản phẩm</h1>
            <p className="ml-auto text-small font-semibold text-primary lg:hidden">Kênh người bán</p>
            <search className="relative w-full lg:ml-auto lg:w-96">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                enterKeyHint="search"
                aria-label="Tìm sản phẩm theo tên"
                placeholder="Tìm theo tên sản phẩm"
                className="pl-10"
                value={words}
                onChange={(event) => setWords(event.target.value)}
              />
            </search>
            <div className="bottom-bar lg:static lg:border-0 lg:p-0">
              <Link href={FORM} className={buttonVariants({ className: 'w-full' })}>
                <Plus aria-hidden="true" /> Thêm sản phẩm
              </Link>
            </div>
          </div>
        </div>
        <div className="sticky top-0 z-10 border-b border-border bg-background">
          <div className="mx-auto max-w-page lg:px-2">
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
        {allStates.map((state) => (
          <TabsContent
            key={state}
            value={state}
            className="mx-auto max-w-page p-2 outline-offset-0 data-ending-style:hidden lg:px-5 lg:py-4"
          >
            <Shown
              products={found.filter(({ status }) => status === state)}
              empty={words.trim() ? <NothingFound words={words} onClear={() => setWords('')} /> : emptyTexts[state]}
              onSend={send}
              onDelete={remove}
            />
          </TabsContent>
        ))}
      </Tabs>
      <p className="px-3 py-4 text-center text-small text-muted-foreground">
        Bản xem thử thiết kế, dữ liệu giả.{' '}
        <a
          className="link inline-block py-3"
          href={address.searchParams.has('shop') ? address.pathname : `${address.pathname}?shop=moi`}
        >
          {address.searchParams.has('shop') ? 'Xem shop có sản phẩm' : 'Xem shop chưa có sản phẩm'}
        </a>
      </p>
      <Notice onClose={() => setNotice(null)}>{notice}</Notice>
    </div>
  );
}

function Shown(props: {
  products: Product[];
  empty: ReactNode;
  onSend: (product: Product) => void;
  onDelete: (product: Product) => void;
}) {
  if (props.products.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-16 text-center text-balance text-muted-foreground">
        <PackageOpen aria-hidden="true" strokeWidth={1.25} className="size-16" />
        {props.empty}
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {props.products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          onSend={() => props.onSend(product)}
          onDelete={() => props.onDelete(product)}
        />
      ))}
    </ul>
  );
}

function NothingFound({ words, onClear }: { words: string; onClear: () => void }) {
  return (
    <>
      <p>
        Không có sản phẩm nào khớp “{words.trim()}” ở trạng thái này. Số bên cạnh từng trạng thái cho biết nơi có kết
        quả.
      </p>
      <Button variant="outline" className="text-foreground" onClick={onClear}>
        Xoá tìm kiếm
      </Button>
    </>
  );
}
