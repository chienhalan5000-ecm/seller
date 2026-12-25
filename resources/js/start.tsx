import { createInertiaApp, router } from '@inertiajs/react';
import type { ComponentType } from 'react';

export type PageModule = { default: ComponentType };

/** Starts one site. `pages` are its files, loaded when they are needed; `site` is its name on the screen. */
export async function start(pages: Record<string, () => Promise<PageModule>>, site: string) {
  await createInertiaApp({
    resolve: async (name) => {
      const load = pages[`./${name}.tsx`];
      if (!load) throw new Error(`There is no page ${name}`);
      return (await load()).default;
    },
    title: (title) => `${title} - ${site}`,
    // The styles are in app.css, because the policy blocks the <style> element that Inertia would add.
    progress: { includeCSS: false },
    // Stays in place while the pages change.
    withApp: (app) => (
      <>
        {/* A page with `data-full-width` uses the whole width and, on a phone, has its own header. */}
        <header className="border-b border-line bg-soft max-lg:has-[+main>[data-full-width]]:hidden">
          <p className="page-width py-3 font-semibold text-brand">{site}</p>
        </header>
        <main
          className="page-width py-8 has-[>[data-full-width]]:max-w-none has-[>[data-full-width]]:p-0"
          tabIndex={-1}
        >
          {app}
        </main>
      </>
    ),
  });
  focusNewPages();
  openFailedVisits();
}

/** A browser starts at the top of a new document. After a visit the focus would stay on a link that is gone. */
function focusNewPages() {
  let path = window.location.pathname;
  router.on('navigate', () => {
    if (path === window.location.pathname) return;
    path = window.location.pathname;
    document.querySelector('main')?.focus();
  });
}

/** Inertia shows an answer that is not a page in a dialog. Opening the address shows the error page of the server. */
function openFailedVisits() {
  let address: URL | null = null;
  router.on('start', ({ detail: { visit } }) => {
    address = visit.method === 'get' && !visit.async ? visit.url : null;
  });
  router.on('httpException', (event) => {
    if (!address) return;
    event.preventDefault();
    window.location.assign(address);
  });
}
