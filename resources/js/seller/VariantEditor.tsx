import { Plus, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';
import { addValue, combinations, type Draft, type Group, limits, priceKey, withGroups, withOnePrice } from './draft.ts';
import { FieldError, FormField, Required } from './FormField.tsx';
import { PriceInput } from './PriceInput.tsx';
import { headCell, useTable } from './table.ts';

type Props = {
  draft: Draft;
  onChange: (draft: Draft) => void;
  errorOf: (field: string) => string | undefined;
};

export function VariantGroups({ draft, onChange, errorOf }: Props) {
  const { groups } = draft;
  const setGroups = (next: Group[]) => onChange(withGroups(draft, next));
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group, index) => (
        <GroupEditor
          // Two groups have no other name than their place, and the text fields inside hold no state of their own.
          key={index}
          id={`group-${index}`}
          title={`Nhóm phân loại ${index + 1}`}
          example={index === 0 ? ['Màu sắc', 'Đen'] : ['Kích cỡ', 'M']}
          group={group}
          errorOf={errorOf}
          onChange={(changed) => setGroups(groups.map((other) => (other === group ? changed : other)))}
          onRemove={() => setGroups(groups.filter((other) => other !== group))}
        />
      ))}
      {groups.length < limits.groups && (
        <Button
          variant="outline"
          className="w-full border-dashed"
          onClick={() => setGroups([...groups, { name: '', values: [] }])}
        >
          <Plus aria-hidden="true" /> {groups.length === 0 ? 'Thêm phân loại' : 'Thêm nhóm phân loại 2'}
        </Button>
      )}
      {groups.length === 0 && (
        <p className="text-small text-muted-foreground">
          Dùng khi sản phẩm có nhiều màu, kích cỡ hoặc dung tích. Tối đa {limits.groups} nhóm.
        </p>
      )}
    </div>
  );
}

function GroupEditor({
  id,
  title,
  example: [exampleName, exampleValue],
  group,
  errorOf,
  onChange,
  onRemove,
}: {
  id: string;
  title: string;
  example: [string, string];
  group: Group;
  errorOf: (field: string) => string | undefined;
  onChange: (group: Group) => void;
  onRemove: () => void;
}) {
  const [text, setText] = useState('');
  const [refused, setRefused] = useState('');
  const box = useRef<HTMLFieldSetElement>(null);
  const add = () => {
    const { values, problem } = addValue(group, text);
    setRefused(problem);
    if (problem) return;
    setText('');
    if (values !== group.values) onChange({ ...group, values });
  };
  return (
    <fieldset ref={box} aria-label={title} tabIndex={-1} className="min-w-0 rounded-box bg-accent p-3 outline-offset-0">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        <Button variant="ghost" size="icon" aria-label={`Xoá ${title.toLocaleLowerCase('vi')}`} onClick={onRemove}>
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-[14rem_1fr] lg:max-xl:grid-cols-1">
        <FormField id={`${id}-name`} label="Tên nhóm" required error={errorOf(`${id}-name`)}>
          {(field) => (
            <Input
              {...field}
              autoComplete="off"
              maxLength={limits.value}
              placeholder={`Ví dụ: ${exampleName}`}
              value={group.name}
              onChange={(event) => onChange({ ...group, name: event.target.value })}
            />
          )}
        </FormField>
        <div>
          <FormField
            id={`${id}-value`}
            label="Giá trị"
            required
            count={`${group.values.length}/${limits.values}`}
            error={refused || errorOf(`${id}-value`)}
          >
            {(field) => (
              <div className="flex gap-2">
                <Input
                  {...field}
                  autoComplete="off"
                  enterKeyHint="done"
                  placeholder={`Ví dụ: ${exampleValue}`}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    setRefused('');
                  }}
                  onKeyDown={(event) => {
                    // Enter also ends a word in some Vietnamese keyboards; that one does not count.
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      add();
                    }
                  }}
                  onBlur={add} // a value that is typed but not added would be lost
                />
                {/* Keeps the focus in the field, and with it the keyboard of a phone. */}
                <Button variant="outline" onMouseDown={(event) => event.preventDefault()} onClick={add}>
                  Thêm
                </Button>
              </div>
            )}
          </FormField>
          {group.values.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {group.values.map((value) => (
                <li key={value} className="flex items-center rounded-box border border-border bg-background pl-3">
                  {value}
                  <button
                    type="button"
                    aria-label={`Xoá ${value}`}
                    className="flex size-11 items-center justify-center text-muted-foreground -outline-offset-3 hover:text-foreground disabled:opacity-50"
                    onClick={() => {
                      onChange({ ...group, values: group.values.filter((other) => other !== value) });
                      box.current?.focus();
                    }}
                  >
                    <X aria-hidden="true" className="size-4.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </fieldset>
  );
}

/** One field without groups. With groups a table with one row per variant; a phone shows a card for each value of the first group. */
export function VariantPrices({ draft, onChange, errorOf }: Props) {
  const [one, setOne] = useState<number>();
  const roles = useTable('40rem');
  const rows = combinations(draft.groups).map((values, index) => ({ values, index }));
  const names = draft.groups.filter(({ values }) => values.length > 0).map(({ name }) => name.trim() || 'Phân loại');
  const priceOf = (values: string[]) => ({
    price: draft.prices[priceKey(values)],
    onPrice: (price: number | undefined) =>
      onChange({ ...draft, prices: { ...draft.prices, [priceKey(values)]: price } }),
  });

  if (draft.groups.length === 0) {
    return (
      <div className="sm:max-w-96">
        <FormField id="price-0" label="Giá bán" required error={errorOf('price-0')}>
          {(field) => <PriceInput {...field} {...priceOf([])} />}
        </FormField>
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground">Thêm giá trị cho nhóm phân loại, rồi đặt giá cho từng phân loại ở đây.</p>
    );
  }

  const cards = names.length === 2 ? Object.values(Object.groupBy(rows, ({ values }) => values[0]!)) : [rows];
  return (
    <div>
      <h3 id="prices-title" className="font-semibold">
        Giá từng phân loại
        <Required />
      </h3>
      <div className="mt-2 rounded-box bg-accent p-3 lg:flex lg:items-center lg:justify-between lg:gap-4">
        <label htmlFor="one-price">Áp dụng một giá cho tất cả</label>
        <div className="mt-1 grid grid-cols-[1fr_auto] gap-2 sm:max-w-96 lg:mt-0 lg:max-w-72">
          <PriceInput id="one-price" price={one} onPrice={setOne} />
          <Button
            variant="outline"
            disabled={one === undefined}
            onClick={() => one !== undefined && onChange(withOnePrice(draft, one))}
          >
            Áp dụng
          </Button>
        </div>
      </div>
      <table
        {...roles.table}
        aria-labelledby={roles.wide ? 'prices-title' : undefined}
        className="mt-3 w-full border-border max-sm:flex max-sm:flex-col max-sm:gap-3 sm:table-fixed sm:border-separate sm:border-spacing-0 sm:rounded-box sm:border"
      >
        <thead className="max-sm:hidden">
          <tr>
            {names.map((name, index) => (
              // Two groups may have the same name while they are typed.
              <th key={index} scope="col" className={`wrap-break-word ${headCell}`}>
                {name}
              </th>
            ))}
            <th scope="col" className={`w-2/5 ${headCell}`}>
              Giá
            </th>
          </tr>
        </thead>
        {cards.map((card) => (
          // A card on a phone.
          <tbody
            key={card![0]!.values[0]}
            {...roles.body}
            className="max-sm:rounded-box max-sm:border max-sm:border-border"
          >
            {card!.map(({ values, index }, place) => {
              const error = errorOf(`price-${index}`);
              return (
                <tr
                  key={priceKey(values)}
                  {...roles.row}
                  className="border-border max-sm:grid max-sm:grid-cols-[1fr_minmax(0,11rem)] max-sm:items-center max-sm:gap-x-3 max-sm:px-3 max-sm:py-2 max-sm:not-last:border-b"
                >
                  {names.length === 2 && place === 0 && (
                    <th
                      scope="rowgroup"
                      rowSpan={card!.length}
                      {...roles.cell}
                      className="border-border text-left wrap-break-word max-sm:col-span-full max-sm:-mx-3 max-sm:-mt-2 max-sm:mb-2 max-sm:border-b max-sm:px-3 max-sm:py-2 sm:border-t sm:border-r sm:p-3 sm:align-top"
                    >
                      <h4 className="font-semibold">{values[0]}</h4>
                    </th>
                  )}
                  <td {...roles.cell} className="min-w-0 border-border sm:border-t sm:px-3">
                    <label htmlFor={`price-${index}`} className="wrap-break-word">
                      {names.length === 2 && <span className="sr-only">Giá {values[0]}, </span>}
                      {names.length === 1 && <span className="sr-only">Giá </span>}
                      {values.at(-1)}
                    </label>
                  </td>
                  <td {...roles.cell} className="border-border sm:border-t sm:px-3 sm:py-1.5">
                    <PriceInput
                      id={`price-${index}`}
                      className="lg:min-h-9"
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `price-${index}-error` : undefined}
                      {...priceOf(values)}
                    />
                    <FieldError id={`price-${index}`} error={error} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}
