// Opens the production image in Chromium, see tests/compose.yaml.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { AxeBuilder } from '@axe-core/playwright';
import { type Browser, type BrowserContextOptions, chromium, type Page } from 'playwright-core';

const SELLER = 'http://seller.ecm.test:8080';
const ADMIN = 'http://admin.ecm.test:8080';
const DESIGN = 'http://design.ecm.test:8080/thiet-ke/san-pham'; // only with APP_ENV=dev
const ORDERS = 'http://design.ecm.test:8080/thiet-ke/don-hang';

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

/** The page shows a change a moment after the click. */
async function until(read: () => Promise<unknown>, wanted: unknown) {
  let last = await read();
  for (let i = 0; i < 40 && last !== wanted; i++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    last = await read();
  }
  assert.equal(last, wanted);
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

// The design of ECM-36. Removed with its pages.
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

test('design: a seller looks through the products by state, sends one and deletes one', async () => {
  const { page, violations, problems, requests, close } = await open(phone);
  await page.goto(DESIGN);
  await page.getByRole('heading', { name: 'Sản phẩm', exact: true }).waitFor();
  report('design list', requests);
  const tab = (name: string) => page.getByRole('tab', { name });
  const cards = page.getByRole('tabpanel').getByRole('listitem');
  assert.equal(await tab('Đang bán (34)').getAttribute('aria-selected'), 'true');
  await until(() => cards.count(), 34);
  await checkPage(page, 390);

  // Without accents, and the counts of all states follow.
  await page.getByRole('searchbox').fill('ao thun');
  await page.waitForFunction(() => document.querySelectorAll('[role=tabpanel] [role=listitem]').length < 34);
  for (const name of await cards.getByRole('heading').allTextContents()) assert.match(name, /^Áo thun/);
  await page.getByRole('searchbox').fill('không có tên này');
  await page.getByRole('button', { name: 'Xoá tìm kiếm' }).click();
  await until(() => cards.count(), 34);

  await tab('Bị từ chối (8)').click();
  await until(() => cards.count(), 8);
  assert.equal(await cards.filter({ hasText: 'Lý do từ chối:' }).count(), 8);
  await checkPage(page, 390);

  await tab('Nháp (7)').click();
  await cards.getByRole('button', { name: 'Gửi duyệt' }).first().click();
  await page.getByRole('status').getByText('Đã gửi duyệt').waitFor();
  await tab('Chờ duyệt (10)').waitFor();
  await until(() => cards.count(), 6);

  await cards.getByRole('button', { name: 'Thao tác khác' }).first().click();
  await page.getByRole('dialog').waitFor();
  await page.waitForTimeout(300); // axe would measure the colours of a sheet that is still fading in
  await checkPage(page, 390);
  await page.getByRole('button', { name: 'Xoá nháp' }).click();
  await tab('Nháp (5)').waitFor();
  await until(() => page.getByRole('dialog').count(), 0);
  await until(() => page.evaluate(() => document.activeElement?.getAttribute('role')), 'tab');
  await until(() => page.evaluate(() => getComputedStyle(document.body).overflow), 'visible'); // the page scrolls again
  await checkPage(page, 390);
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await tab('Nháp (6)').waitFor();

  // Going back from the form ends on the same tab.
  await cards.getByRole('link', { name: 'Sửa' }).first().click();
  await page.getByRole('heading', { name: 'Sửa sản phẩm' }).waitFor();
  await page.goBack();
  await until(() => tab('Nháp (7)').getAttribute('aria-selected'), 'true');

  await page.goto(`${DESIGN}?shop=moi`);
  for (const name of ['Nháp', 'Chờ duyệt', 'Đang bán', 'Bị từ chối', 'Đã gỡ']) {
    await tab(`${name} (0)`).click();
    assert.ok((await page.getByRole('tabpanel', { name }).innerText()).length > 20, name);
  }
  await checkPage(page, 390);
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('design: a seller fills in a product with two groups of variants and sends it', async () => {
  const { page, violations, problems, requests, close } = await open(phone);
  const methods = new Set<string>();
  page.on('request', (request) => methods.add(request.method()));
  await page.goto(`${DESIGN}/them`);
  await page.getByRole('heading', { name: 'Thêm sản phẩm' }).waitFor();
  report('design form', requests);
  await checkPage(page, 390);

  // A draft may be incomplete, a product that is sent may not.
  await page.getByRole('button', { name: 'Lưu nháp' }).click();
  await page.getByRole('status').getByText('Nháp được lưu').waitFor();
  const send = page.getByRole('button', { name: 'Gửi duyệt' });
  const focused = () => page.evaluate(() => document.activeElement?.id);
  await send.click();
  await page.getByRole('status').getByText('Còn 4 chỗ cần sửa').waitFor();
  await until(focused, 'name');
  assert.match((await page.locator('#name').getAttribute('aria-describedby')) ?? '', /name-error/);
  await page.getByText('Nhập tên sản phẩm').waitFor();
  await checkPage(page, 390);
  await page.getByLabel('Tên sản phẩm').fill('Áo thun nữ cổ tròn');
  await page.getByRole('status').getByText('Còn 3 chỗ cần sửa').waitFor();

  // The category in two levels, then again by search.
  await send.click();
  await until(focused, 'category');
  await page.getByRole('button', { name: 'Ngành hàng' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Thời trang nữ' }).click();
  await sheet.getByRole('button', { name: 'Áo thun nữ' }).waitFor();
  await page.waitForTimeout(300);
  await checkPage(page, 390);
  await page.setViewportSize({ width: 390, height: 400 }); // as with the keyboard open, so that the list has to scroll
  await sheet.getByRole('list').evaluate((list) => list.scrollBy(0, 200));
  await until(() => sheet.getByRole('list').evaluate((list) => list.scrollTop > 0), true);
  await page.setViewportSize(phone.viewport);
  await sheet.getByRole('button', { name: 'Áo thun nữ' }).click();
  await sheet.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Ngành hàng' }).click();
  await sheet.getByRole('searchbox').fill('quan jean');
  await sheet.getByRole('button', { name: 'Quần jean nam' }).click();
  await sheet.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: /^Ngành hàng .*Thời trang nam › Quần jean nam$/ }).waitFor();

  await page.getByLabel('Mô tả').fill('Vải dày vừa, giặt máy được.');
  await page.getByLabel('Thương hiệu').selectOption('Lá Sen');
  await page.getByLabel('Chất liệu').selectOption('Jean');

  // The dots come while typing, also in the middle of the number.
  const price = page.getByLabel('Giá bán');
  await price.pressSequentially('150000');
  assert.equal(await price.inputValue(), '150.000');
  await price.press('Home');
  await price.press('ArrowRight');
  await price.pressSequentially('2');
  assert.equal(await price.inputValue(), '1.250.000');
  await price.press('Backspace');
  assert.equal(await price.inputValue(), '150.000');

  const group = (number: number) => page.getByRole('group', { name: `Nhóm phân loại ${number}` });
  await page.getByRole('button', { name: 'Thêm phân loại' }).click();
  await group(1).getByLabel('Tên nhóm').fill('Màu sắc');
  for (const value of ['Đen', 'Trắng']) {
    await group(1).getByLabel('Giá trị').fill(value);
    await group(1).getByLabel('Giá trị').press('Enter');
  }
  await page.getByRole('button', { name: 'Thêm nhóm phân loại 2' }).click();
  await send.click();
  await until(focused, 'group-1-name');
  await group(2).getByLabel('Tên nhóm').fill('Kích cỡ');
  for (const value of ['M', 'L', 'm']) {
    await group(2).getByLabel('Giá trị').fill(value);
    await group(2).getByRole('button', { name: 'Thêm' }).click();
  }
  await group(2).getByText('Đã có “M”').waitFor();
  await group(2).getByLabel('Giá trị').fill('');

  // Spec 01: not sent while a variant has no price.
  assert.equal(await page.getByLabel('Giá Đen, M').inputValue(), '150.000');
  assert.equal(await page.getByLabel('Giá Trắng, M').inputValue(), '');
  await send.click();
  await until(focused, 'price-1'); // a value that is added later has no price yet
  await checkPage(page, 390);
  await page.getByLabel('Áp dụng một giá cho tất cả').fill('189000');
  await page.getByRole('button', { name: 'Áp dụng' }).click();
  for (const name of ['Đen, M', 'Đen, L', 'Trắng, M', 'Trắng, L']) {
    assert.equal(await page.getByLabel(`Giá ${name}`).inputValue(), '189.000');
  }
  await page.getByLabel('Giá Trắng, L').fill('199000');
  await checkPage(page, 390);
  await send.click();
  await page.getByRole('dialog', { name: 'Đã gửi duyệt' }).waitFor();
  await page.waitForTimeout(300);
  await checkPage(page, 390);
  await page.getByRole('link', { name: 'Thêm sản phẩm khác' }).click();
  await page.waitForFunction(() => document.querySelector<HTMLInputElement>('#name')?.value === '');

  assert.deepEqual([...methods], ['GET']); // nothing is stored
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('design: the state of a product says what a seller may change', async () => {
  const { page, violations, problems, close } = await open(phone);
  await page.goto(`${DESIGN}?tab=rejected`);
  await page.getByRole('link', { name: 'Sửa' }).first().click();
  await page.getByText('Sửa theo lý do dưới đây').waitFor();
  assert.notEqual(await page.getByLabel('Tên sản phẩm').inputValue(), '');
  await checkPage(page, 390);

  await page.goto(`${DESIGN}?tab=on_sale`);
  await page.getByRole('link', { name: 'Xem' }).first().click();
  assert.equal(await page.getByLabel('Tên sản phẩm').isDisabled(), true);
  assert.equal(await page.locator('#price-0').isDisabled(), false);
  await page.getByRole('button', { name: 'Lưu giá' }).waitFor();
  await checkPage(page, 390);

  await page.goto(`${DESIGN}?tab=removed`);
  await page.getByRole('link', { name: 'Xem' }).first().click();
  assert.equal(await page.locator('#price-0').isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: /Lưu|Gửi/ }).count(), 0);
  await checkPage(page, 390);
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('design: both pages on a desktop', async () => {
  const { page, violations, problems, close } = await open({ viewport: { width: 1280, height: 800 } });
  for (const path of ['', '?tab=rejected', '/them', '/them?id=1000']) {
    await page.goto(DESIGN + path);
    await page.getByRole('heading', { level: 1 }).waitFor();
    await checkPage(page, 1280);
  }
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('design: a seller looks through the orders, the most urgent first', async () => {
  const { page, violations, problems, requests, close } = await open(phone);
  await page.goto(ORDERS);
  await page.getByRole('heading', { name: 'Đơn hàng', exact: true }).waitFor();
  report('design orders', requests);
  const tab = (name: string) => page.getByRole('tab', { name });
  const cards = page.getByRole('tabpanel').getByRole('listitem');
  assert.equal(await tab('Chờ giao hãng (10)').getAttribute('aria-selected'), 'true');
  await until(() => cards.count(), 10);
  // The words say it, not only the colour.
  assert.match(
    await cards.first().innerText(),
    /Đã trễ[\s\S]*Đã trễ hạn Thứ Tư, 23\/12\. Đơn tự huỷ khi hết Thứ Sáu, 25\/12\./,
  );
  assert.equal(await cards.filter({ hasText: 'Đã trễ hạn' }).count(), 2);
  assert.equal(await cards.filter({ hasText: 'Sắp trễ.' }).count(), 3);
  const example = cards.filter({ hasText: 'ECM2612250001-1' });
  assert.match(await example.innerText(), /480\.000[\s\S]*Trần Minh Anh\s+09xx xxx 123/);
  await checkPage(page, 390);

  const search = page.getByRole('searchbox');
  await search.fill('tran minh');
  await until(() => cards.count(), 1);
  await search.fill('0001-1');
  await until(() => cards.count(), 1);
  await search.fill('không có đơn này');
  await page.getByRole('button', { name: 'Xoá tìm kiếm' }).click();
  await until(() => cards.count(), 10);

  for (const [name, count, text] of [
    ['Đang giao', 7, 'Hãng đang giao.'],
    ['Đã giao', 12, 'chờ đối soát'],
    ['Giao không thành', 4, 'Kiện đang về shop.'],
    ['Đã huỷ', 5, 'Tự huỷ vì quá 4 ngày làm việc'],
  ] as const) {
    await tab(`${name} (${count})`).click();
    await until(() => cards.count(), count);
    await cards.filter({ hasText: text }).first().waitFor();
    await checkPage(page, 390);
  }

  // The way between the two lists, without a new document.
  await page.getByRole('link', { name: 'Sản phẩm' }).click();
  await page.getByRole('heading', { name: 'Sản phẩm', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await page.getByRole('heading', { name: 'Đơn hàng', exact: true }).waitFor();
  assert.equal(requests.filter(({ type }) => type === 'Document').length, 1);

  await page.goto(`${ORDERS}?shop=moi`);
  for (const name of ['Chờ giao hãng', 'Đang giao', 'Đã giao', 'Giao không thành', 'Đã huỷ']) {
    await tab(`${name} (0)`).click();
    assert.ok((await page.getByRole('tabpanel', { name }).innerText()).length > 20, name);
  }
  await checkPage(page, 390);
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('design: the orders with the keyboard only, and on a desktop', async () => {
  const { page, violations, problems, close } = await open({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${ORDERS}?tab=failed`);
  await page.getByRole('tab', { name: 'Giao không thành (4)' }).focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await until(() => page.getByRole('tab', { name: 'Đã giao (12)' }).getAttribute('aria-selected'), 'true');
  for (const tab of ['waiting', 'failed']) {
    await page.goto(`${ORDERS}?tab=${tab}`);
    await page.getByRole('heading', { level: 1 }).waitFor();
    await checkPage(page, 1280);
  }
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('design: a seller hands a parcel over to the carrier', async () => {
  const { page, violations, problems, requests, close } = await open(phone);
  const methods = new Set<string>();
  page.on('request', (request) => methods.add(request.method()));
  await page.goto(`${ORDERS}/ECM2612250001-1`);
  await page.getByRole('heading', { name: 'Đơn ECM2612250001-1' }).waitFor();
  report('design order', requests);
  const text = (await page.locator('main').innerText()).replaceAll('\u00a0', ' ');
  for (const part of [
    'Hàng cần gói (3)',
    '0900 000 123',
    'Hãng thu khi giao\n480.000 ₫',
    'Dự kiến\n452.500 ₫',
    'Hạn Thứ Ba, 29/12',
  ]) {
    assert.ok(text.includes(part), `${part} is not in ${text}`);
  }
  await checkPage(page, 390);

  const sheet = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Đã giao cho hãng' }).click();
  await sheet.waitFor();
  await page.waitForTimeout(300); // axe would measure the colours of a sheet that is still fading in
  await checkPage(page, 390);
  await sheet.getByRole('button', { name: 'Chưa giao' }).click();
  await sheet.waitFor({ state: 'detached' });
  await until(() => page.evaluate(() => document.activeElement?.textContent), 'Đã giao cho hãng'); // back on the button

  await page.getByRole('button', { name: 'Đã giao cho hãng' }).click();
  await sheet.getByRole('button', { name: 'Đã giao cho hãng' }).click();
  await sheet.waitFor({ state: 'detached' });
  await page.getByRole('status').getByText('Đã ghi nhận').waitFor();
  assert.equal(await page.getByRole('button', { name: /Huỷ đơn|Đã giao cho hãng/ }).count(), 0);
  // The buttons are gone, so the focus is on what the page says now.
  await until(() => page.evaluate(() => document.activeElement?.textContent?.startsWith('Đang giao.')), true);
  await checkPage(page, 390);

  // The list knows it, without a new document.
  await page.getByRole('link', { name: 'Về danh sách đơn' }).click();
  await page.getByRole('tab', { name: 'Chờ giao hãng (9)' }).waitFor();
  assert.equal(await page.getByRole('tab', { name: 'Đang giao (8)' }).getAttribute('aria-selected'), 'true');
  await until(
    () => page.getByRole('tabpanel').getByRole('listitem').first().getByRole('heading').innerText(),
    'ECM2612250001-1',
  );

  assert.deepEqual([...methods], ['GET']); // nothing is sent
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('design: a seller cancels an order, but not without a reason', async () => {
  const { page, violations, problems, close } = await open(phone);
  await page.goto(ORDERS);
  // The whole card opens the order.
  await page
    .getByRole('tabpanel')
    .getByRole('listitem')
    .first()
    .click({ position: { x: 60, y: 90 } });
  await page.getByRole('heading', { name: 'Các mốc' }).waitFor();
  await page.getByText('Đã trễ hạn').waitFor();
  await checkPage(page, 390);

  await page.getByRole('button', { name: 'Huỷ đơn' }).click();
  const sheet = page.getByRole('dialog', { name: 'Huỷ đơn' });
  await sheet.getByRole('button', { name: 'Huỷ đơn' }).click();
  await sheet.getByText('Chọn lý do huỷ').waitFor();
  await until(() => page.evaluate(() => document.activeElement?.getAttribute('type')), 'radio');
  await page.waitForTimeout(300);
  await checkPage(page, 390);

  // On a low screen the reasons scroll, and the buttons stay.
  await page.setViewportSize({ width: 390, height: 360 });
  await sheet.getByLabel('Không gửi được tới địa chỉ này').check();
  assert.ok(await sheet.getByRole('button', { name: 'Huỷ đơn' }).isVisible());
  await page.setViewportSize(phone.viewport);
  await sheet.getByLabel('Hết hàng').check();
  await sheet.getByRole('button', { name: 'Huỷ đơn' }).click();
  await sheet.waitFor({ state: 'detached' });
  await page.getByText('Shop huỷ: Hết hàng.').waitFor();
  assert.equal(await page.getByRole('button', { name: /Huỷ đơn|Đã giao cho hãng/ }).count(), 0);
  assert.equal(await page.evaluate(() => document.querySelectorAll('style').length), 0);
  await checkPage(page, 390);

  // A reload brings the invented data back.
  await page.reload();
  await page.getByRole('button', { name: 'Huỷ đơn' }).waitFor();
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('design: a sheet that does not load says so', async () => {
  const { page, violations, close } = await open(phone);
  await page.goto(`${ORDERS}/ECM2612250001-1`);
  await page.getByRole('button', { name: 'Huỷ đơn' }).waitFor();
  await page.route('**/build/assets/**', (route) => route.abort());
  await page.getByRole('button', { name: 'Huỷ đơn' }).click();
  await page.getByRole('status').getByText('Chưa mở được').waitFor();
  assert.deepEqual(violations, []);
  await close();
});

test('design: an order in every state, on a phone and on a desktop', async () => {
  for (const options of [phone, { viewport: { width: 1280, height: 800 } }]) {
    const { page, violations, problems, close } = await open(options);
    for (const tab of ['waiting', 'shipping', 'delivered', 'failed', 'cancelled']) {
      await page.goto(`${ORDERS}?tab=${tab}`);
      await page.getByRole('link', { name: 'Xem đơn' }).first().click();
      await page.getByRole('heading', { name: 'Các mốc' }).waitFor();
      assert.equal(
        await page.getByRole('button', { name: /Huỷ đơn|Đã giao cho hãng/ }).count(),
        tab === 'waiting' ? 2 : 0,
      );
      await checkPage(page, options.viewport.width);
    }
    assert.deepEqual([violations, problems], [[], []]);
    await close();
  }
});

// The desktop layout of ECM-50, from 1024 px.
const wide = (width: number, height: number) => ({ viewport: { width, height } });
const EXAMPLE = `${ORDERS}/ECM2612250001-1`;
const clean = (text: string) => text.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ').trim();

/** What `checkPage` finds, and an id that is used twice: labels and errors would point to the wrong element. */
async function checkDesktop(page: Page) {
  await checkPage(page, page.viewportSize()!.width);
  const ids = await page.evaluate(() => Array.from(document.querySelectorAll('[id]'), ({ id }) => id));
  assert.deepEqual(
    ids.filter((id, i) => ids.indexOf(id) !== i),
    [],
  );
}

/** The accessible names that the next presses of Tab reach. */
async function tabStops(page: Page, count: number) {
  const names: string[] = [];
  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Tab');
    names.push(clean((await page.locator(':focus').ariaSnapshot()).split('\n')[0]!));
  }
  return names;
}

test('desktop: the menu leads to both lists, says where one is, and counts the orders that wait', async () => {
  const { page, violations, problems, requests, close } = await open(wide(1280, 800));
  const menu = page.getByRole('navigation', { name: 'Kênh người bán' });
  const entry = (name: string) => menu.getByRole('link', { name });
  for (const [address, name, current] of [
    [DESIGN, 'Sản phẩm', 'page'],
    [`${DESIGN}/them`, 'Sản phẩm', 'true'],
    [ORDERS, 'Đơn hàng', 'page'],
    [EXAMPLE, 'Đơn hàng', 'true'],
  ] as const) {
    await page.goto(address);
    await menu.getByText('Nhà May An Nhiên').waitFor();
    assert.equal(await menu.getByRole('link').count(), 2); // none for a page that does not exist
    assert.equal(await entry(name).getAttribute('aria-current'), current, address);
    assert.equal(await menu.locator('[aria-current]').count(), 1);
    await entry('Đơn hàng 10 đơn chờ giao hãng').waitFor();
  }
  const documents = requests.filter(({ type }) => type === 'Document').length;
  await entry('Sản phẩm').click();
  await page.getByRole('heading', { name: 'Sản phẩm', exact: true }).waitFor();
  await entry('Đơn hàng').click();
  await page.getByRole('heading', { name: 'Đơn hàng', exact: true }).waitFor();
  assert.equal(requests.filter(({ type }) => type === 'Document').length, documents);
  assert.equal(await menu.getByRole('link').count(), 2);

  await page.goto(`${ORDERS}?shop=moi`);
  await entry('Đơn hàng').waitFor();
  assert.equal(clean(await entry('Đơn hàng').innerText()), 'Đơn hàng');
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('desktop: both lists are tables with headings', async () => {
  const { page, violations, problems, close } = await open(wide(1440, 900));
  const headings = async () => (await page.getByRole('columnheader').allInnerTexts()).map(clean);
  const rows = page.getByRole('row').filter({ has: page.getByRole('cell') });
  /** Rows that are on the screen from top to bottom, without scrolling. */
  const visible = () =>
    rows.evaluateAll((all) => all.filter((row) => row.getBoundingClientRect().bottom <= window.innerHeight).length);

  await page.goto(DESIGN);
  await page.getByRole('table', { name: 'Sản phẩm: Đang bán' }).waitFor();
  assert.deepEqual(await headings(), ['Sản phẩm', 'Giá', 'Trạng thái', 'Sửa lần cuối', 'Thao tác']);
  assert.equal(await rows.count(), 34);
  assert.ok((await visible()) >= 9, `${await visible()} products are visible`);
  assert.equal(await page.getByRole('rowheader').count(), 34);

  await page.getByRole('tab', { name: 'Bị từ chối (8)' }).click();
  await until(() => rows.count(), 8);
  const names = await page.getByRole('rowheader').allInnerTexts();
  assert.equal(names.filter((text) => text.includes('Lý do từ chối:')).length, 8); // under the name

  await page.goto(ORDERS);
  await page.getByRole('table', { name: 'Đơn hàng: Chờ giao hãng' }).waitFor();
  assert.deepEqual(await headings(), ['Mã đơn', 'Hàng', 'Người nhận', 'Thu hộ', 'Hạn giao hãng', 'Thao tác']);
  assert.equal(await rows.count(), 10);
  const cells = (row: number) => rows.nth(row).getByRole('cell').allInnerTexts();
  assert.match(clean((await cells(0))[3]!), /^Đã trễ hạn Thứ Tư, 23\/12\. Đơn tự huỷ khi hết Thứ Sáu, 25\/12\.$/);
  assert.match(clean((await cells(2))[3]!), /^Sắp trễ\. Giao cho hãng trong hôm nay/);
  const example = rows.filter({ hasText: 'ECM2612250001-1' });
  const [, receiver, amount] = await example.getByRole('cell').allInnerTexts();
  assert.deepEqual([clean(receiver!), clean(amount!)], ['Trần Minh Anh 09xx xxx 123', '480.000 ₫']);

  await page.getByRole('tab', { name: 'Đã huỷ (5)' }).click();
  await until(async () => (await headings())[4], 'Tình trạng');
  await page.getByRole('searchbox').fill('khong co');
  await page.getByRole('button', { name: 'Xoá tìm kiếm' }).waitFor();
  assert.equal(await page.getByRole('table').count(), 0);
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('desktop: the sections of the form can be reached, and say where something is missing', async () => {
  const { page, violations, problems, close } = await open(wide(1280, 800));
  await page.goto(DESIGN);
  await page.getByRole('link', { name: 'Thêm sản phẩm' }).click();
  const sections = page.getByRole('navigation', { name: 'Các phần của sản phẩm' });
  await sections.waitFor();
  assert.equal(await sections.getByText('chỗ cần sửa').count(), 0);
  await page.getByLabel('Tên sản phẩm').fill('Áo thun nữ cổ tròn');

  await sections.getByRole('link', { name: 'Phân loại và giá' }).click();
  const prices = page.locator('section', { has: page.getByRole('heading', { name: 'Phân loại và giá' }) });
  await until(() => prices.evaluate((section) => section === document.activeElement), true);
  const { y, height } = (await prices.boundingBox())!;
  assert.ok(y > 50 && y + Math.min(height, 200) < 730, `the section is at ${y}`); // between the header and the buttons
  assert.equal(await page.getByLabel('Tên sản phẩm').inputValue(), 'Áo thun nữ cổ tròn');

  await page.getByRole('button', { name: 'Gửi duyệt' }).click();
  await sections.getByRole('link', { name: 'Thông tin cơ bản 2 chỗ cần sửa' }).waitFor();
  await sections.getByRole('link', { name: 'Phân loại và giá 1 chỗ cần sửa' }).waitFor();
  assert.equal(clean(await sections.getByRole('link', { name: 'Thuộc tính' }).innerText()), 'Thuộc tính');
  await checkDesktop(page);
  await page.getByLabel('Giá bán').fill('150000');
  await until(() => sections.getByText('chỗ cần sửa').count(), 1);

  // Save and send are in view, wherever one is.
  for (const top of [0, 10_000]) {
    await page.evaluate((to) => window.scrollTo(0, to), top);
    for (const name of ['Lưu nháp', 'Gửi duyệt']) {
      const box = (await page.getByRole('button', { name }).boundingBox())!;
      assert.ok(box.y >= 0 && box.y + box.height <= 800, name);
    }
  }
  // The jump is no step of the history: Inertia would open the page again and drop what was typed.
  await page.goBack();
  await page.getByRole('heading', { name: 'Sản phẩm', exact: true }).waitFor();
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('desktop: the preview follows the input, and one price goes to every row of the table', async () => {
  const { page, violations, problems, close } = await open(wide(1280, 800));
  await page.goto(`${DESIGN}/them`);
  const preview = page.getByRole('region', { name: 'Người mua nhìn thấy' });
  const shown = async () => clean(await preview.innerText());
  assert.match(await shown(), /Tên sản phẩm Chưa có giá/);
  assert.equal(await preview.locator('img').count(), 0);

  await page.getByLabel('Tên sản phẩm').fill('Quần jean nam ống đứng');
  await page.getByRole('button', { name: 'Ngành hàng' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('quan jean');
  await page.getByRole('dialog').getByRole('button', { name: 'Quần jean nam' }).click();
  await page.getByLabel('Giá bán').fill('150000');
  assert.match(await shown(), /Quần jean nam ống đứng 150\.000 ₫/);
  assert.match((await preview.locator('img').getAttribute('src')) ?? '', /\/build\/assets\/quan-/);

  await page.getByRole('button', { name: 'Thêm phân loại' }).click();
  const group = (number: number) => page.getByRole('group', { name: `Nhóm phân loại ${number}` });
  const fill = async (number: number, name: string, values: string[]) => {
    await group(number).getByLabel('Tên nhóm').fill(name);
    for (const value of values) {
      await group(number).getByLabel('Giá trị').fill(value);
      await group(number).getByLabel('Giá trị').press('Enter');
    }
  };
  await fill(1, 'Màu sắc', ['Đen', 'Trắng']);
  await page.getByRole('button', { name: 'Thêm nhóm phân loại 2' }).click();
  await fill(2, 'Kích cỡ', ['M', 'L', 'XL']);

  const table = page.getByRole('table', { name: 'Giá từng phân loại' });
  assert.deepEqual((await table.getByRole('columnheader').allInnerTexts()).map(clean), ['Màu sắc', 'Kích cỡ', 'Giá']);
  assert.equal(await table.getByRole('row').count(), 1 + 6);
  assert.equal(await table.getByRole('rowheader', { name: 'Đen' }).getAttribute('rowspan'), '3');
  const all = page.getByLabel('Áp dụng một giá cho tất cả');
  assert.ok((await all.boundingBox())!.y < (await table.boundingBox())!.y); // above the table
  await all.fill('189000');
  await page.getByRole('button', { name: 'Áp dụng' }).click();
  for (const field of await table.getByRole('textbox').all()) assert.equal(await field.inputValue(), '189.000');
  assert.match(await shown(), /ống đứng 189\.000 ₫/);
  await page.getByLabel('Giá Trắng, XL').fill('219000');
  assert.match(await shown(), /ống đứng từ 189\.000 ₫/);
  await checkDesktop(page);
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('desktop: an order shows its state and what can be done at the top, and the menu counts on', async () => {
  const { page, violations, problems, close } = await open(wide(1280, 800));
  const buttons = page.getByRole('button', { name: /Huỷ đơn|Đã giao cho hãng/ });
  for (const [tab, name] of [
    ['shipping', 'Đang giao.'],
    ['delivered', 'Đã giao.'],
    ['failed', 'Giao không thành.'],
    ['cancelled', 'Đã huỷ.'],
  ]) {
    await page.goto(`${ORDERS}?tab=${tab}`);
    await page
      .getByRole('link', { name: /^Xem đơn/ })
      .first()
      .click();
    await page.getByText(name!, { exact: true }).waitFor();
    assert.equal(await buttons.count(), 0, tab);
  }

  await page.goto(EXAMPLE);
  const goods = page.getByRole('table', { name: 'Hàng cần gói' });
  assert.deepEqual((await goods.getByRole('columnheader').allInnerTexts()).map(clean), [
    'Sản phẩm',
    'Phân loại',
    'Đơn giá',
    'Số lượng',
    'Thành tiền',
  ]);
  assert.deepEqual((await goods.getByRole('row').nth(1).getByRole('cell').allInnerTexts()).map(clean), [
    'Trắng, M',
    '150.000 ₫',
    'x2',
    '300.000 ₫',
  ]);
  // The points of time stand next to each other.
  const tops = await page
    .locator('section', { has: page.getByRole('heading', { name: 'Các mốc' }) })
    .getByRole('listitem')
    .evaluateAll((steps) => steps.map((step) => step.getBoundingClientRect().top));
  assert.equal(tops.length, 3);
  assert.equal(new Set(tops).size, 1);

  assert.equal(await buttons.count(), 2);
  await page.setViewportSize({ width: 1280, height: 500 });
  for (const top of [0, 10_000]) {
    await page.evaluate((to) => window.scrollTo(0, to), top);
    for (const part of [...(await buttons.all()), page.getByText('Chờ giao hãng.', { exact: true })]) {
      const { y } = (await part.boundingBox())!;
      assert.ok(y >= 0 && y < 130, `${y}`);
    }
  }
  const waiting = page.getByRole('navigation', { name: 'Kênh người bán' }).getByRole('link', { name: 'Đơn hàng' });
  assert.equal(clean(await waiting.innerText()), 'Đơn hàng 10 đơn chờ giao hãng');
  await page.getByRole('button', { name: 'Đã giao cho hãng' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đã giao cho hãng' }).click();
  await page.getByText('Đang giao.', { exact: true }).waitFor();
  await until(() => buttons.count(), 0);
  assert.equal(clean(await waiting.innerText()), 'Đơn hàng 9 đơn chờ giao hãng');
  await waiting.click();
  await page.getByRole('tab', { name: 'Chờ giao hãng (9)' }).waitFor();
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

test('desktop: Tab goes through a page as the eye does', async () => {
  const { page, violations, problems, close } = await open(wide(1280, 800));
  const menu = ['link "Sản phẩm"', 'link "Đơn hàng 10 đơn chờ giao hãng"'];
  const stops = async (address: string, count: number) => {
    await page.goto(address);
    await page.getByRole('heading', { level: 1 }).waitFor();
    return (await tabStops(page, count)).map((text) => /^- (\w+ "[^"]*")/.exec(text)?.[1] ?? text);
  };
  assert.deepEqual(await stops(ORDERS, 6), [
    ...menu,
    'searchbox "Tìm đơn theo mã đơn hoặc tên người nhận"',
    'tab "Chờ giao hãng (10)"',
    'tabpanel "Chờ giao hãng (10)"',
    'link "Xem đơn ECM2612210202-1"',
  ]);
  assert.deepEqual((await stops(DESIGN, 6)).slice(2, 5), [
    'searchbox "Tìm sản phẩm theo tên"',
    'link "Thêm sản phẩm"',
    'tab "Đang bán (34)"',
  ]);
  assert.deepEqual(await stops(EXAMPLE, 6), [
    ...menu,
    'link "Về danh sách đơn"',
    'button "Huỷ đơn"',
    'button "Đã giao cho hãng"',
    'link "0900 000 123"',
  ]);
  assert.deepEqual(await stops(`${DESIGN}/them`, 8), [
    ...menu,
    'link "Về danh sách sản phẩm"',
    'link "Thông tin cơ bản"',
    'link "Thuộc tính"',
    'link "Phân loại và giá"',
    'textbox "Tên sản phẩm (bắt buộc)"',
    'button "Ngành hàng (bắt buộc) Chọn ngành hàng"',
  ]);
  assert.deepEqual([violations, problems], [[], []]);
  await close();
});

for (const [width, height] of [
  [1024, 768],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
] as const) {
  test(`desktop: every page at ${width} pixels fits and has no finding`, async () => {
    const { page, violations, problems, close } = await open(wide(width, height));
    for (const address of [
      ...['', '?tab=draft', '?tab=rejected', '?shop=moi', '/them', '/them?id=1000', '/them?id=1016'].map(
        (path) => DESIGN + path,
      ),
      ...['', '?tab=shipping', '?tab=failed', '?shop=moi', '/ECM2612250001-1'].map((path) => ORDERS + path),
    ]) {
      await page.goto(address);
      await page.getByRole('heading', { level: 1 }).waitFor();
      await checkDesktop(page);
    }
    for (const tab of ['waiting', 'failed', 'cancelled']) {
      await page.goto(`${ORDERS}?tab=${tab}`);
      await page
        .getByRole('link', { name: /^Xem đơn/ })
        .first()
        .click();
      await page.getByRole('heading', { name: 'Các mốc' }).waitFor();
      await checkDesktop(page);
    }
    assert.deepEqual([violations, problems], [[], []]);
    await close();
  });
}
