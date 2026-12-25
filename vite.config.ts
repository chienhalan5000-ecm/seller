import tailwindcss from '@tailwindcss/vite';
import laravel from 'laravel-vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
  // Base UI marks its files with 'use client', which means nothing here and gives a warning for each.
  build: { rolldownOptions: { checks: { moduleLevelDirective: false } } },
  plugins: [
    laravel({
      // One entry per site, so that neither gets the code of the other. The pages are found by the entries.
      input: ['resources/css/app.css', 'resources/js/seller.tsx', 'resources/js/admin.tsx'],
      assets: ['resources/icon.svg', 'resources/images/*.svg'],
    }),
    tailwindcss(),
  ],
});
