import { type PageModule, start } from './start.tsx';

await start(import.meta.glob<PageModule>('./*.tsx', { base: './admin/pages' }), 'Quản trị sàn');
