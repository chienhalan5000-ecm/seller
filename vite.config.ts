import tailwindcss from '@tailwindcss/vite';
import laravel from 'laravel-vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    laravel({
      // One entry per site, so that neither gets the code of the other. The pages are found by the entries.
      input: ['resources/css/app.css', 'resources/js/seller.tsx', 'resources/js/admin.tsx'],
      assets: 'resources/icon.svg',
    }),
    tailwindcss(),
  ],
});
