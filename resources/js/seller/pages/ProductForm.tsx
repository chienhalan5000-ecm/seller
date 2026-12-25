import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, CircleAlert, ImagePlus } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button, buttonVariants } from '../../ui/button.tsx';
import { Input, NativeSelect, Textarea } from '../../ui/input.tsx';
import { CategoryPicker } from '../CategoryPicker.tsx';
import {
  attributeValue,
  type Category,
  categoryOf,
  type Draft,
  emptyDraft,
  type Group,
  lengthOf,
  limits,
  priceKey,
  priceProblems,
  type Problem,
  problems,
} from '../draft.ts';
import { FormField } from '../FormField.tsx';
import { Menu } from '../Menu.tsx';
import { Notice } from '../Notice.tsx';
import { LOAD_FAILED, useOnDemand } from '../on-demand.ts';
import { ProductPreview } from '../ProductPreview.tsx';
import { LIST, type State, states } from '../products.ts';
import { VariantGroups, VariantPrices } from '../VariantEditor.tsx';

type Product = {
  id: number;
  name: string;
  category_id: string;
  description: string;
  attributes: Record<string, string>;
  groups: Group[];
  prices: { values: string[]; price: number }[];
  status: State;
  reason: string | null;
};

/** In the order of the page. The name of a field says to which one it belongs. */
const sections = {
  'thong-tin': 'Thông tin cơ bản',
  'thuoc-tinh': 'Thuộc tính',
  gia: 'Phân loại và giá',
};
const sectionOf = (field: string): keyof typeof sections => {
  if (field.startsWith('attribute-')) return 'thuoc-tinh';
  return /^(group|price)-/.test(field) ? 'gia' : 'thong-tin';
};

const draftOf = (product: Product): Draft => ({
  name: product.name,
  categoryId: product.category_id,
  description: product.description,
  attributes: { ...product.attributes },
  groups: product.groups,
  prices: Object.fromEntries(product.prices.map(({ values, price }) => [priceKey(values), price])),
});

/**
 * The design of ECM-36: a new product, or `?id=` with an invented one. It sends nothing, because the site has no login and
 * no CSRF check yet. What spec 01 forbids in the state of the product is locked.
 */
export default function ProductForm({ categories, product }: { categories: Category[]; product: Product | null }) {
  const state = product?.status ?? 'draft';
  const mayEdit = state === 'draft' || state === 'rejected';
  const mayPrice = state !== 'removed';
  const title = !product ? 'Thêm sản phẩm' : mayEdit ? 'Sửa sản phẩm' : mayPrice ? 'Xem và đổi giá' : 'Xem sản phẩm';

  const [draft, setDraft] = useState(product ? draftOf(product) : emptyDraft);
  const [checked, setChecked] = useState(false);
  const [notice, setNotice] = useState<ReactNode>(null);
  const [sent, setSent] = useState(false);
  const [ProductSent, loadSent] = useOnDemand(async () => (await import('../ProductSent.tsx')).ProductSent);
  const change = (changed: Partial<Draft>) => setDraft({ ...draft, ...changed });

  // After the first try the errors follow every change, so each one goes away as soon as it is solved.
  const open = mayEdit ? problems(draft, categories) : priceProblems(draft);
  const errorOf = (field: string) => (checked ? open.find((problem) => problem.field === field)?.text : undefined);
  const attributes = categoryOf(categories, draft.categoryId)?.parent.attributes;

  const send = () => {
    setSent(true);
    loadSent().catch(() => setNotice(LOAD_FAILED));
  };
  const check = (whenComplete: () => void) => {
    setNotice(null);
    if (open[0]) {
      flushSync(() => setChecked(true)); // the error has to be there when the field gets the focus
      goTo(open[0].field);
    } else {
      whenComplete();
    }
  };

  return (
    <div data-full-width className="min-h-dvh bg-accent pb-44 lg:pb-24 lg:pl-menu">
      <Head title={title} />
      <Menu />
      <header className="sticky top-0 z-10 border-b border-border bg-background">
        <div className="mx-auto flex max-w-224 items-center gap-1 p-1 sm:px-3 lg:h-16 lg:max-w-wide">
          <Link
            href={`${LIST}?tab=${state}`}
            aria-label="Về danh sách sản phẩm"
            className={buttonVariants({ variant: 'ghost', size: 'icon' })}
          >
            <ArrowLeft aria-hidden="true" />
          </Link>
          <h1 className="text-lead font-semibold">{title}</h1>
        </div>
      </header>

      <div className="lg:mx-auto lg:grid lg:max-w-wide lg:grid-cols-[9rem_minmax(0,1fr)_13rem] lg:gap-4 lg:px-6 lg:py-4 xl:grid-cols-[11rem_minmax(0,1fr)_15rem] xl:gap-5">
        <SectionList problems={checked ? open : []} />
        <form
          noValidate
          autoComplete="off"
          className="mx-auto flex max-w-224 flex-col gap-2 sm:gap-4 sm:p-4 lg:mx-0 lg:max-w-none lg:p-0"
          onSubmit={(event) => event.preventDefault()}
        >
          {product && <StateNote product={product} />}

          <Section id="thong-tin" locked={!mayEdit}>
            <div>
              <p className="mb-1 font-semibold">Ảnh sản phẩm</p>
              <div className="flex items-center gap-3 rounded-box border border-dashed border-input p-3 text-small text-muted-foreground">
                <ImagePlus aria-hidden="true" strokeWidth={1.5} className="size-9 shrink-0" />
                Tải ảnh lên sẽ có ở bản sau. Hiện tại sản phẩm dùng ảnh minh hoạ của ngành hàng.
              </div>
            </div>
            <FormField
              id="name"
              label="Tên sản phẩm"
              required
              hint="Nên có loại hàng, chất liệu và điểm nổi bật."
              count={`${lengthOf(draft.name)}/${limits.nameTo}`}
              error={errorOf('name')}
            >
              {(field) => (
                <Input
                  {...field}
                  placeholder="Ví dụ: Áo thun nữ cổ tròn vải cotton"
                  value={draft.name}
                  onChange={(event) => change({ name: event.target.value })}
                />
              )}
            </FormField>
            <FormField id="category" label="Ngành hàng" required error={errorOf('category')}>
              {(field) => (
                <CategoryPicker
                  id={field.id}
                  invalid={field['aria-invalid']}
                  describedBy={field['aria-describedby']}
                  categories={categories}
                  value={draft.categoryId}
                  onChange={(categoryId) => change({ categoryId })}
                  onLoadFailed={() => setNotice(LOAD_FAILED)}
                />
              )}
            </FormField>
            <FormField
              id="description"
              label="Mô tả"
              required
              count={`${lengthOf(draft.description)}/${limits.description}`}
              error={errorOf('description')}
            >
              {(field) => (
                <Textarea
                  {...field}
                  placeholder="Chất liệu, kích thước, cách dùng và bảo quản"
                  value={draft.description}
                  onChange={(event) => change({ description: event.target.value })}
                />
              )}
            </FormField>
          </Section>

          <Section id="thuoc-tinh" locked={!mayEdit}>
            {attributes ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {attributes.map((attribute) => (
                  <FormField
                    key={attribute.id}
                    id={`attribute-${attribute.id}`}
                    label={attribute.name}
                    required={attribute.required}
                    error={errorOf(`attribute-${attribute.id}`)}
                  >
                    {(field) => (
                      <NativeSelect
                        {...field}
                        value={attributeValue(draft, attribute)}
                        onChange={(event) =>
                          change({ attributes: { ...draft.attributes, [attribute.id]: event.target.value } })
                        }
                      >
                        <option value="">Chọn</option>
                        {attribute.options.map(({ name }) => (
                          <option key={name}>{name}</option>
                        ))}
                      </NativeSelect>
                    )}
                  </FormField>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">Chọn ngành hàng trước. Mỗi ngành hàng có thuộc tính riêng.</p>
            )}
          </Section>

          <Section id="gia" locked={!mayPrice}>
            {mayEdit && <VariantGroups draft={draft} onChange={setDraft} errorOf={errorOf} />}
            <VariantPrices draft={draft} onChange={setDraft} errorOf={errorOf} />
          </Section>
        </form>
        <ProductPreview draft={draft} categories={categories} />
      </div>

      {mayPrice && (
        <div className="bottom-bar lg:left-menu lg:px-0">
          <div className="mx-auto max-w-216 lg:max-w-wide lg:px-6">
            <output>
              {checked && open[0] && (
                <button
                  type="button"
                  className="mb-3 flex min-h-11 w-full items-center gap-2 rounded-box bg-bad-soft px-3 text-left text-small text-bad"
                  onClick={() => goTo(open[0]!.field)}
                >
                  <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
                  <span className="flex-1 font-semibold">Còn {open.length} chỗ cần sửa</span>
                  <span className="underline">Đến chỗ đầu tiên</span>
                </button>
              )}
            </output>
            <div className="flex gap-2 *:flex-1 sm:justify-end sm:*:flex-none">
              {mayEdit ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() =>
                      setNotice('Nháp được lưu cả khi còn thiếu thông tin. Đây là bản xem thử nên chưa lưu gì.')
                    }
                  >
                    Lưu nháp
                  </Button>
                  <Button onClick={() => check(send)}>Gửi duyệt</Button>
                </>
              ) : (
                <Button
                  onClick={() =>
                    check(() =>
                      setNotice('Giá mới có hiệu lực ngay, không cần duyệt lại. Đây là bản xem thử nên chưa lưu gì.'),
                    )
                  }
                >
                  Lưu giá
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
      <Notice raised onClose={() => setNotice(null)}>
        {notice}
      </Notice>

      {ProductSent && <ProductSent name={draft.name.trim()} open={sent} onOpenChange={setSent} />}
    </div>
  );
}

function goTo(id: string, block: ScrollLogicalPosition = 'center') {
  const element = document.getElementById(id);
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block });
}

/** At the left of a desktop: jumps to a section, and after the first try says how much is missing there. */
function SectionList({ problems: found }: { problems: Problem[] }) {
  return (
    <nav aria-label="Các phần của sản phẩm" className="max-lg:hidden">
      <ul className="sticky top-20 flex flex-col gap-1 text-small">
        {Object.entries(sections).map(([id, title]) => {
          const count = found.filter(({ field }) => sectionOf(field) === id).length;
          return (
            <li key={id}>
              <a
                href={`#${id}`}
                className="flex min-h-11 flex-col justify-center rounded-box px-3 py-2 font-semibold hover:bg-background hover:text-primary"
                onClick={(event) => {
                  // Not as a step of the history: going back over it, Inertia opens the page again and the input is lost.
                  event.preventDefault();
                  goTo(id, 'start');
                }}
              >
                {title}{' '}
                {count > 0 && (
                  <span className="flex items-center gap-1.5 font-normal text-bad">
                    <CircleAlert aria-hidden="true" className="size-4.5 shrink-0" /> {count} chỗ cần sửa
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Section({ id, locked, children }: { id: keyof typeof sections; locked: boolean; children: ReactNode }) {
  const title = sections[id];
  return (
    <section
      id={id}
      tabIndex={-1}
      className="scroll-mt-14 border-y border-border bg-background px-3 py-4 outline-offset-0 sm:rounded-box sm:border-x sm:p-5 lg:scroll-mt-20"
    >
      <h2 className="mb-3 text-lead font-semibold">{title}</h2>
      <fieldset disabled={locked} className="flex min-w-0 flex-col gap-5">
        <legend className="sr-only">{title}</legend>
        {children}
      </fieldset>
    </section>
  );
}

/** Why a product is as it is, and what the seller can do now. */
function StateNote({ product: { status, reason } }: { product: Product }) {
  const texts: Record<State, string> = {
    draft: '',
    waiting: 'Sản phẩm đang chờ duyệt. Bạn vẫn đổi giá được, thông tin khác thì chưa sửa được.',
    on_sale: 'Sản phẩm đang bán. Bạn đổi giá được bất cứ lúc nào, không cần duyệt lại.',
    rejected: 'Sửa theo lý do dưới đây rồi gửi lại.',
    removed: 'Sàn đã gỡ sản phẩm này, nên không sửa được nữa.',
  };
  if (!texts[status]) return null;
  return (
    <div className={`px-3 py-3 sm:rounded-box sm:px-5 ${reason ? 'bg-bad-soft' : 'bg-warn-soft'}`}>
      <p>
        <strong>{states[status].name}.</strong> {texts[status]}
      </p>
      {reason && <p className="mt-1">Lý do: {reason}</p>}
    </div>
  );
}
