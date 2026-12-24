// Opens the production image in Chromium, see tests/compose.yaml.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { AxeBuilder } from '@axe-core/playwright';
import { type Browser, type BrowserContextOptions, chromium, type Page } from 'playwright-core';

const SELLER = 'http://seller.ecm.test:8080';
const ADMIN = 'http://admin.ecm.test:8080';

const screens: Record<string, BrowserContextOptions & { viewport: { width: number; height: number } }> = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true },
};

let browser: Browser;
before(async () => {
  browser = await chromium.launch();
});
after(() => browser.close());

type Request = { url: string; type: string; status: number; bytes: number };

/** A page that remembers everything that must not happen, and every request with the bytes on the wire. */
async function open(options: BrowserContextOptions = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const violations: string[] = [];
  const problems: string[] = [];
  const requests: Request[] = [];
  // Works although the policy forbids inline scripts, because the browser itself runs it.
  await page.exposeFunction('reportViolation', (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const { reportViolation } = window as unknown as { reportViolation: (text: string) => void };
      reportViolation(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));

  const network = await context.newCDPSession(page);
  await network.send('Network.enable');
  const pending = new Map<string, Request>();
  network.on('Network.requestWillBeSent', ({ requestId, request, type }) => {
    pending.set(requestId, { url: request.url, type: type ?? '', status: 0, bytes: 0 });
  });
  network.on('Network.responseReceived', ({ requestId, response }) => {
    const request = pending.get(requestId);
    if (request) request.status = response.status;
  });
  network.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    const request = pending.get(requestId);
    if (request) requests.push({ ...request, bytes: encodedDataLength });
  });
  return { page, violations, problems, requests, close: () => context.close() };
}

async function checkPage(page: Page, width: number) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(
    violations.map(({ id, impact, nodes }) => [id, impact, nodes.map(({ html }) => html)]),
    [],
  );
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(wide <= width, `the page is ${wide} pixels wide`);
}

/** Pictures for the README, only when SCREENSHOTS names a folder. */
async function screenshot(page: Page, name: string) {
  const folder = process.env['SCREENSHOTS'];
  if (folder) await page.screenshot({ path: `${folder}/${name}.png`, fullPage: true });
}

function report(name: string, requests: Request[]) {
  const scripts = requests.filter(({ type }) => type === 'Script');
  const sum = (list: Request[]) => list.reduce((total, { bytes }) => total + bytes, 0);
  console.log(
    `${name}: ${requests.length} requests, ${sum(requests)} bytes; JavaScript ${scripts.length} files, ${sum(scripts)} bytes`,
  );
  for (const { url, type, bytes } of requests) console.log(`  ${type} ${new URL(url).pathname} ${bytes}`);
}

for (const [name, screen] of Object.entries(screens)) {
  test(`a seller filters the products and opens one, on a ${name}`, async () => {
    const { page, violations, problems, requests, close } = await open(screen);
    await page.goto(SELLER);
    await page.getByRole('heading', { name: 'Sản phẩm', exact: true }).waitFor();
    assert.equal(await page.title(), 'Sản phẩm - Kênh người bán');
    await checkPage(page, screen.viewport.width);
    await screenshot(page, `seller-products-${name}`);
    if (name === 'desktop') report('first page', requests);

    // React works: the list changes without a request.
    const loaded = requests.length;
    const rows = page.getByRole('row').filter({ has: page.getByRole('cell') });
    assert.equal(await rows.count(), 8);
    await page.getByLabel('Trạng thái').selectOption('Hết hàng');
    assert.equal(await rows.count(), 2);
    await page.getByRole('status').getByText('2 sản phẩm').waitFor();
    assert.equal(requests.length, loaded);

    // The visit does not load a new document: the mark on `window` stays, and there is no second request for HTML.
    await page.evaluate(() => Object.assign(window, { mark: 'the same document' }));
    await rows.getByRole('link').first().click();
    await page.getByRole('heading', { name: 'Sản phẩm mẫu 4' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/san-pham/4');
    assert.equal(await page.title(), 'Sản phẩm mẫu 4 - Kênh người bán');
    assert.equal(await page.evaluate(() => (window as unknown as { mark?: string }).mark), 'the same document');
    assert.equal(requests.filter(({ type }) => type === 'Document').length, 1);
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'MAIN'); // for screen readers
    await checkPage(page, screen.viewport.width);
    await screenshot(page, `seller-product-${name}`);
    if (name === 'desktop') report('visit', requests.slice(loaded));

    await page.goBack();
    await page.getByRole('heading', { name: 'Sản phẩm', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => (window as unknown as { mark?: string }).mark), 'the same document');

    assert.deepEqual([violations, problems], [[], []]);
    assert.deepEqual([...new Set(requests.map(({ url }) => new URL(url).origin))], [SELLER]);
    await close();
  });

  test(`an admin opens the products that wait, on a ${name}`, async () => {
    const { page, violations, problems, requests, close } = await open(screen);
    await page.goto(ADMIN);
    await page.getByRole('heading', { name: 'Sản phẩm chờ duyệt' }).waitFor();
    assert.equal(await page.title(), 'Sản phẩm chờ duyệt - Quản trị sàn');
    await checkPage(page, screen.viewport.width);
    await screenshot(page, `admin-review-${name}`);
    if (name === 'desktop') report('admin page', requests);
    assert.deepEqual([violations, problems], [[], []]);
    assert.deepEqual([...new Set(requests.map(({ url }) => new URL(url).origin))], [ADMIN]);
    await close();
  });
}

test('the progress bar of a slow visit has its styles', async () => {
  const { page, violations, problems, close } = await open();
  await page.goto(SELLER);
  await page.route('**/san-pham/1', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.getByRole('link', { name: 'Sản phẩm mẫu 1' }).click();
  const bar = page.locator('#nprogress .bar');
  await bar.waitFor();
  const style = await bar.evaluate((element) => {
    const { position, height, transform, backgroundColor } = getComputedStyle(element);
    return { position, height, moved: transform !== 'none', coloured: backgroundColor !== 'rgba(0, 0, 0, 0)' };
  });
  assert.deepEqual(style, { position: 'fixed', height: '3px', moved: true, coloured: true });
  await page.getByRole('heading', { name: 'Sản phẩm mẫu 1' }).waitFor();
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('a visit that fails ends on an error page, not in raw JSON', async () => {
  const { page, violations, close } = await open();
  await page.goto(SELLER);
  // A list that is out of date: the product is gone.
  await page.route('**/san-pham/1', (route) => route.continue({ url: `${SELLER}/san-pham/999` }));
  await page.getByRole('link', { name: 'Sản phẩm mẫu 1' }).click();
  await page.getByRole('heading', { name: 'Không tìm thấy trang' }).waitFor();
  assert.equal(await page.locator('dialog').count(), 0);
  await checkPage(page, 1280);
  await screenshot(page, 'error-desktop');
  await page.getByRole('link', { name: 'Về trang đầu' }).click();
  await page.getByRole('heading', { name: 'Sản phẩm', exact: true }).waitFor();
  assert.deepEqual(violations, []);
  await close();
});

test('control: the policy blocks inline code, and the checks above would notice', async () => {
  const { page, violations, problems, close } = await open();
  await page.goto(SELLER);
  await page.getByRole('heading', { name: 'Sản phẩm', exact: true }).waitFor();
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.attack = 1';
    const style = document.createElement('style');
    style.textContent = 'h1 { color: red }';
    document.head.append(script, style);
    document.body.setAttribute('style', 'color: red');
    // Later, because the browser allows eval to the code of the test itself.
    // oxlint-disable-next-line no-eval
    setTimeout(() => window.eval('window.attack = 2'), 0);
  });
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => 'attack' in window), false);
  const blocked = ['script-src eval', 'script-src-elem inline', 'style-src-attr inline', 'style-src-elem inline'];
  assert.deepEqual(violations.toSorted(), blocked);
  assert.ok(problems.length >= blocked.length);
  await close();
});
