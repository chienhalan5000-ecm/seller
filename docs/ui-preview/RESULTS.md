# Design preview of the seller screens (ECM-36)

Measured 2026-12-24 on the PC in containers. The screens are a design to tap through, with invented data. Nothing is stored,
and the pages send no request other than GET.

| Address on http://100.73.139.102:3011 | Screen |
|---|---|
| `/thiet-ke/san-pham` | Product list. `?tab=draft`, `waiting`, `on_sale`, `rejected`, `removed` |
| `/thiet-ke/san-pham?shop=moi` | The same for a shop without products: the empty text of each tab. Linked at the end of the list |
| `/thiet-ke/san-pham/them` | New product |
| `/thiet-ke/san-pham/them?id=<id>` | The same form with a product of the list; what its state forbids is locked |

Data: `app/DesignProducts.php`, 64 products of 14 kinds in 8 categories, fixed seed, own generator, because the image has no
Faker. The rules of the form are in `resources/js/seller/draft.ts`, without React, so ECM-7 can keep them.

## Start, stop, test

On the PC in `/opt/ecm/ui-ecm36`, a copy of this branch:

    dc() { docker compose -f tests/compose.yaml -f docs/ui-preview/compose.yaml "$@"; }
    dc up -d --build --wait preview      # start, or bring up to date
    dc rm -sf preview                    # stop
    dc run --rm seller-test-npm npm ci && dc run --rm seller-test-npm npm run check
    dc run --rm seller-test-php composer check
    dc run --rm --build seller-test-browser

The project is `ui-ecm36` with own images, network and database. The preview has 256 MiB, uses 58 MiB, and comes back after a
restart of the PC. A browser sends `Host: 100.73.139.102:3011` and Laravel compares the name without the port, so
`SELLER_HOST=100.73.139.102` is enough and the host check is unchanged.

## Numbers

| Check | Result |
|---|---|
| `npm run check` | format, lint, types clean; 13 tests pass, 9 of them new |
| `composer check` | Pint and PHPStan clean; 75 tests, about 980 assertions pass; before 69 tests. One run of about 30 failed, see Not proven |
| Browser, Chromium, production image | 11 tests pass, 4 of them new; five runs in a row |
| axe, all rules, 390 px and 1280 px | 0 findings in 18 checks, with sheets open and with errors shown |
| CSP violations, console errors and warnings | 0 |
| Touch targets below 44 px, text of fields below 16 px | none on list, form, errors and category sheet |
| `APP_ENV=production` | 404 on every design address, 200 with `dev`. With the condition removed the test fails |

JavaScript over the network, first visit with an empty cache:

| Page | JavaScript | Against the start page | Built files with gzip |
|---|---|---|---|
| Start page `/` | 121.9 kB | | 113.3 kB |
| Product list | 157.1 kB | +35.2 kB | 147.3 kB |
| Product form | 156.3 kB | +34.5 kB | 146.5 kB |

About 27 kB of the difference is the shared file with the dialog of Base UI and the icons. **The budget test stops at 150 kB, so the
next component does not fit without a decision.**

## Components

shadcn/ui, style `base-nova` (Base UI 1.10.0), copied by hand and cut down: button, input, textarea, native-select, sheet, tabs,
badge. The sheet is a Base UI Dialog; it comes from the bottom on a phone and stands in the middle from 640 px.

**CSP.** The policy in `Caddyfile` is unchanged. The documentation of Base UI names three users of `<style>`: ScrollArea, Select and
PasswordField. None is used, so `CSPProvider` is not needed. Proof under the real header: 0 `<style>` elements with the sheet
closed, open and closed again, and 0 violations while it is opened, searched, scrolled and closed. The existing control test shows that
the listener would report one. The fallback to a native `<dialog>` was not needed. Radix was not tried.

**No `cn`.** The documentation of shadcn now imports the package `cn`. It takes our `text-small` for a colour: `cn('text-small
text-brand')` returned `text-brand` only. It can be configured, at the price of more JavaScript. Classes are joined with
`class-variance-authority` instead, so `className` adds to a component and cannot replace a class of a variant.

New packages: `@base-ui/react` 1.10.0, `class-variance-authority` 0.7.1, `lucide-react` 1.96.0. `npm audit`: 0 vulnerabilities.

## Tokens

New: `on-brand` #ffffff (same as in storefront-web), `bad` #b3261e, `bad-soft` #fdecea, `field` #8c7784 (border of fields),
`text-tiny` 12 px, `text-lead` 19 px (same as in storefront-web).

| shadcn/ui | ours | shadcn/ui | ours |
|---|---|---|---|
| `background`, `popover` | `page` | `muted-foreground` | `muted` |
| `foreground`, `popover-foreground`, `accent-foreground` | `ink` | `destructive` | `bad` |
| `primary`, `ring` | `brand` | `border` | `line` |
| `primary-foreground` | `on-brand` | `input` | `field` |
| `accent` | `soft` | `muted` | **not mapped** |

`muted` is a background there and a text colour here, so a copied component writes `accent` for `muted`. **storefront-web needs the same
mapping; this was not agreed with ECM-35.**

## Decisions where the brief was silent

- *Actions.* Draft: Sửa, Gửi duyệt (only when complete), behind "…" Xoá nháp. Rejected: "Sửa để gửi lại", behind "…" Xoá. Waiting and on
  sale: Xem, behind "…" Đổi giá. Removed: only Xem. **Deleting is not in spec 01.** It can be undone from the message.
- *One form for new, edit, view and price.* Spec 01 allows a new price at any time, so a waiting or selling product has only its
  prices open. A removed one is locked.
- *Limits.* Name 10 to 120 characters, description required and up to 3000, 20 values per group, 20 characters per value, price 1.000 to
  500.000.000 ₫. Which attributes are required is invented per category. Spec 01 gives no numbers.
- *Prices* stay when a group changes. A value that is added later has no price, so nothing is sent with a price nobody chose.
- *Errors* follow every change after the first try. The summary is in the bottom bar and leads to the first error.
- *Search* ignores accents and looks at the start of words; the counts of all tabs follow it. The tab is in the address.
- *Default tab* is Đang bán. The list shows all products, without pages.
- *Phone header:* the pages hide the bar "Kênh người bán" below 1024 px and have their own (`data-full-width` in `start.tsx`).
- `viewport-fit=cover` in `app.blade.php` for all pages; without it a phone reports no safe area.

## Changes to existing tests

`PagesTest::pages()` has the two new pages. `sites.test.ts` has four new tests and a helper, `tests/compose.yaml` a second site with
`APP_ENV=dev`. No existing test was changed.

## Not proven

- A real phone, Safari, a screen reader. Above all the bottom bar and the category sheet with the keyboard of iOS open.
- `ci.yml` with the second site; it has not run on GitHub.
- **Why PHPUnit failed once.** One `composer check` ended with a failed test and the name was not kept. The 23 complete runs of PHPUnit
  right after it, on the same code, passed. `tests/Server` has older tests with limits of 0.2 to 0.9 s, and ECM-35 built its image on the
  same machine at about that time; that this was the cause is a guess.
- Leaving the form with unsaved input gives no warning. A long name is cut in its one-line field on a phone, only while it is edited.
- The checks run in the browser only. ECM-7 has to repeat them on the server.
- A long list: 34 cards at most were on one tab.
