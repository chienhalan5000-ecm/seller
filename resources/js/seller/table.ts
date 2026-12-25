import { useSyncExternalStore } from 'react';

const asTable = { wide: true, table: {}, body: {}, row: {}, cell: {} } as const;
const asCards = {
  wide: false,
  table: { role: 'presentation' },
  body: { role: 'list' },
  row: { role: 'listitem' },
  cell: { role: 'presentation' },
} as const;

/**
 * One markup for both sizes: a table on a wide screen, and below `from` a list of cards that CSS arranges from the same
 * cells. A row that is no table row any more has no meaning for a screen reader, so there the roles say that it is a list.
 */
export function useTable(from = '64rem') {
  const query = `(min-width: ${from})`;
  const wide = useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    () => window.matchMedia(query).matches,
  );
  return wide ? asTable : asCards;
}

/** A heading of a column. */
export const headCell = 'px-3 py-2 text-left text-small font-semibold text-muted-foreground';
/** A cell of a list that is a table from 1024 px. */
export const listCell = 'lg:border-t lg:border-border lg:px-3 lg:py-2 lg:text-small';
