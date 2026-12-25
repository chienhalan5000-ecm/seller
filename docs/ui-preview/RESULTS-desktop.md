# Desktop layout of the seller screens (ECM-50)

Measured 2026-12-25 on the PC in containers. From 1024 px the four pages have their own layout; below it nothing changes. Invented data,
only GET requests, no new package, no change under `.github` or in the policy.

| Address on http://100.73.139.102:3011 (3013 while it was built) | What a desktop shows |
|---|---|
| all four | Menu at the left: Sản phẩm, Đơn hàng with the number that waits, shop name. The current page is marked. Content up to 1440 px |
| `/thiet-ke/san-pham` | Table: Sản phẩm (picture, name, variants, reason), Giá, Trạng thái, Sửa lần cuối, Thao tác. 9 whole rows at 1440x900, before 6 |
| `/thiet-ke/san-pham/them` | Sections at the left that jump and count their errors, the form, the card as a buyer sees it. Prices in one table, "Áp dụng" above it |
| `/thiet-ke/don-hang` | Table: Mã đơn, Hàng, Người nhận, Thu hộ, Hạn giao hãng (other tabs: Tình trạng), Thao tác. 9 whole rows at 1440x900, before 4 |
| `/thiet-ke/don-hang/<parcel>` | State and both actions stay at the top, goods as a table, horizontal timeline, receiver and amounts at the right |

**One markup.** Every list is a real `<table>` with `<th scope>`. Below 1024 px (prices: 640 px) CSS arranges the same cells as the old cards
and `useTable()` in `resources/js/seller/table.ts` turns the roles into a list, because a row that is no table row any more says nothing to a
screen reader. ARIA in HTML (W3C) allows any role on `tr` once the table has none. The same hook puts receiver and amount in the order of the
size, and the two actions of an order at the top or at the thumb. Nothing is rendered twice; hidden by CSS on one size are the menu, the
sections and the preview (desktop), the link to the other list and the date in the line under the name (phone).

## Start, test

On the PC in `/opt/ecm/ui-ecm50`. The override is outside git, `../ui-ecm50-local/override.yaml`, as in [RESULTS-orders.md](RESULTS-orders.md) with
`ui-ecm50`, port 3013 and images `ecm-dev/ui-ecm50-*`. `../ui-ecm50-local/dc` is `docker compose` with the three files.

    dc up -d --build --wait preview      # stop: dc rm -sf preview
    dc run --rm seller-test-npm npm ci && dc run --rm seller-test-npm npm run check
    dc run --rm seller-test-php composer check
    dc run --rm --build seller-test-browser

Full output of the runs: `../ui-ecm50-local/logs`. Pictures: `phone.mjs`, `compare.mjs` and `desk.mjs` there.

## Numbers

| Check | Result |
|---|---|
| `npm run check` | clean; 19 tests pass, 2 new |
| `composer check` | Pint and PHPStan clean; 92 tests, 1,603 assertions pass, 2 tests new |
| Browser, Chromium, production image | 27 tests pass, 10 new; 3 runs of the final build, 5 of the one before it |
| The 10 new tests against the unchanged branch | 6 fail. The 4 that only guard width, axe, ids and CSP pass there too |
| axe, all rules | 0 findings on 15 pages and states at 1024, 1280, 1440 and 1920 px, and in all older checks |
| CSP violations, console errors and warnings, double ids, sideways overflow | 0 |
| `APP_ENV=production` | still 404 (`DesignTest`, unchanged) |

JavaScript with gzip, the numbers of the budget test (limit 150 kB), and over the network on a first visit:

| Page | Before | After | Network before | Network after |
|---|---|---|---|---|
| Product list | 135.5 kB | 137.3 kB | 151.5 kB | 153.2 kB |
| Product form | 129.3 kB | 132.5 kB | 145.2 kB | 149.0 kB |
| Order list | 134.4 kB | 136.1 kB | 149.2 kB | 150.8 kB |
| Order | 125.1 kB | 127.3 kB | 138.4 kB | 141.3 kB |

The budget counts files with gzip; over the network two pages are above 150 kB, one of them already before.

## The phone

54 full-page or first-screen pictures at 390x844, scale 2, before the first edit and after the last: all tabs, empty tabs, search, menu,
category box, variants, errors, every state of an order, both sheets. Nothing is masked.

- **On a browser whose own screen is 390x844 at scale 2: 54 of 54 identical.**
- With Playwright's emulated phone 52 of 54. `form-price` has lines moved by 1 px, `orders-delivered` one pixel with another shade. An earlier
  run also had `form-sent`, which was identical in the last. The form comes in two pictures from run to run, 1 px apart; one is the
  old picture. On the real screen the unchanged branch does the same (6 of 20 loads, the new one 3 of 20), but under emulation only the new
  one did. It looks like Chromium rounding the font before the scale is set; the cause is not proven.
- 25 of the 54 accessibility trees differ. The same content in another order: a product says its variants, date and reason before its price, and the
  name of a variant group is inside its first row. In an order price and quantity are two paragraphs instead of one.

## Changes to existing tests

- `sites.test.ts`: one wait looks for `[role=tabpanel] [role=listitem]` instead of `[role=tabpanel] > ul > li`, which would find nothing now.
  Everything else in the old tests is as it was, also at 1280 px.
- `PagesTest::pages()`: the new fields `shop.name`, `shop.waiting` on the four pages and `categories.*.children.*.picture` on the form.

## Decisions where the brief was silent

- *1024 to 1279 px:* the menu is 80 px wide with the name under the icon, and the order table has no pictures. The tables need the room.
- *Order buttons at the top, form buttons at the bottom.* Who fills in a form ends at its bottom; an order is decided at the state.
- *The jump to a section* is no step of the history. Going back over it, Inertia opens the page again and the input is lost.
- *Preview:* picture of the category, name, lowest price ("từ" when others cost more). A category without a product has no picture. Rating, sold
  count and place are not known to the form, so a line says that they come later.
- *The number in the menu* is sent with every page and goes down when an order is handed over or cancelled. A new shop has none.
- *The menu is inside `<main>`*, because the frame around all pages is shared with the admin site and knows no page data.
- *An order opens with its button only*; on a phone the whole card still does. A link over a whole table row is not safe in every browser.
- *The "…" menu* of a product stays a box in the middle. Names of goods are cut at one line in the order table, complete in the order.
- *New tokens:* `--container-wide` 90rem, `--spacing-menu` 5rem and 13rem. New sizes `row` and `rowIcon` of the button, 36 px high from 1024 px.

## Not proven

- Safari, Firefox, a screen reader, a real phone. `ci.yml` has not run on GitHub.
- Other fonts: everything was measured with Liberation Sans. The lines have a fixed height, so 9 rows should stay; columns may wrap elsewhere.
- 640 to 1023 px was not compared with before. The prices are a table there as well.
- The order page has free space at the bottom left when an order has one or two goods.
- Leaving the form with unsaved input still gives no warning.
