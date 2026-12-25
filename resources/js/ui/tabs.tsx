// From shadcn/ui, style base-nova, cut down to what is used: our tokens, 44 px high, no dark theme.
import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import { type ReactNode, useEffect, useRef } from 'react';

export const Tabs = TabsPrimitive.Root;
export const TabsContent = TabsPrimitive.Panel;

function show(tab: Element | null | undefined) {
  tab?.scrollIntoView({ inline: 'center', block: 'nearest' }); // returns a promise in new browsers
}

/** One line that scrolls sideways when it does not fit. */
export function TabsList({ children, label }: { children: ReactNode; label: string }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    show(list.current?.querySelector('[data-active]'));
  }, []);
  return (
    <TabsPrimitive.List ref={list} aria-label={label} className="flex [scrollbar-width:none] overflow-x-auto px-1">
      {children}
    </TabsPrimitive.List>
  );
}

export function TabsTrigger({ value, children }: { value: string; children: ReactNode }) {
  return (
    <TabsPrimitive.Tab
      value={value}
      data-slot="tabs-trigger"
      onClick={(event) => show(event.currentTarget)}
      className="relative min-h-12 shrink-0 px-3 whitespace-nowrap text-muted-foreground -outline-offset-4 after:absolute after:inset-x-3 after:bottom-0 after:h-0.75 after:rounded-t-box hover:text-foreground data-active:font-semibold data-active:text-primary data-active:after:bg-primary"
    >
      {children}
    </TabsPrimitive.Tab>
  );
}
