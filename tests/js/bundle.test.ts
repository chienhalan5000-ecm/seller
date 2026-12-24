// Reads the built files, so it runs after `npm run build`.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

type Chunk = { file: string; imports?: string[]; dynamicImports?: string[]; css?: string[]; assets?: string[] };
const manifest = JSON.parse(readFileSync('public/build/manifest.json', 'utf8')) as Record<string, Chunk>;
const read = (file: string) => readFileSync(`public/build/${file}`);
const pageNames = (site: string) => readdirSync(`resources/js/${site}/pages`).map((file) => parse(file).name);

/** Every file that the browser can reach from an entry, now or after a visit to another page. */
function reachable(key: string, seen = new Set<string>()): Set<string> {
  const chunk = manifest[key];
  assert.ok(chunk, `${key} is not in the manifest`);
  if (seen.has(chunk.file)) return seen;
  for (const file of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) seen.add(file);
  for (const next of [...(chunk.imports ?? []), ...(chunk.dynamicImports ?? [])]) reachable(next, seen);
  return seen;
}

/** What the files of one site say about the other: the path of its code and the names of its pages. */
function traces(site: string, other: string): string[] {
  const names = [...pageNames(other), `${other}/`, ...(other === 'admin' ? ['Quản trị sàn'] : ['Kênh người bán'])];
  const files = [...reachable(`resources/js/${site}.tsx`), manifest['resources/css/app.css']!.file];
  return files.flatMap((file) => names.filter((name) => `${file}\n${read(file).toString()}`.includes(name)));
}

test('no file of the seller site has code or a page name of the admin site, and the other way round', () => {
  assert.deepEqual(traces('seller', 'admin'), []);
  assert.deepEqual(traces('admin', 'seller'), []);
  // The search does find them where they belong.
  for (const site of ['seller', 'admin']) assert.ok(traces(site, site).length > pageNames(site).length);
});

test('nothing in the built files needs a looser policy', () => {
  for (const file of new Set([...reachable('resources/js/seller.tsx'), ...reachable('resources/js/admin.tsx')])) {
    const text = read(file).toString();
    for (const pattern of [/\beval\(/, /new Function\(/, /["'`]data:/]) assert.doesNotMatch(text, pattern, file);
  }
});

for (const site of ['seller', 'admin']) {
  test(`the first page of the ${site} site stays within its JavaScript budget`, () => {
    for (const page of pageNames(site)) {
      const files = new Set<string>();
      for (const key of [`resources/js/${site}.tsx`, `resources/js/${site}/pages/${page}.tsx`]) {
        const queue = [key];
        for (let next = queue.pop(); next; next = queue.pop()) {
          files.add(manifest[next]!.file);
          queue.push(...(manifest[next]!.imports ?? []));
        }
      }
      let [raw, gzip] = [0, 0];
      for (const file of files) {
        raw += read(file).length;
        gzip += gzipSync(read(file)).length;
      }
      console.log(`${site} ${page}: ${files.size} files, ${raw} bytes, ${gzip} with gzip`);
      assert.ok(gzip < 150_000, `${page} needs ${gzip} bytes`);
    }
  });
}
