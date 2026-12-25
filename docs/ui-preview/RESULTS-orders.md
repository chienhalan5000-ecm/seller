# Design preview of the seller order screens (ECM-44, ECM-45)

**Since 2026-12-25** these screens run together with the product screens on port 3011 from `compose.yaml` as in [RESULTS.md](RESULTS.md); the
override and port 3014 below are history. Run again on that preview: `npm run check` 17, `composer check` 90, browser 17, all passed.
The drawings do not follow the colour of the variant, so a white shirt is drawn pink here and white in storefront-web.

Measured 2026-12-25 on the PC in containers. Invented data, nothing is stored, only GET requests.

| Address on http://100.73.139.102:3011 | Ticket | Screen |
|---|---|---|
| `/thiet-ke/don-hang` | ECM-44 | Orders. `?tab=waiting`, `shipping`, `delivered`, `failed`, `cancelled` |
| `/thiet-ke/don-hang?shop=moi` | ECM-44 | The same for a shop without orders: the empty text of each tab |
| `/thiet-ke/don-hang/ECM2612250001-1` | ECM-45 | The example of section 5 of the business rules |
| `/thiet-ke/don-hang/ECM2612250001-2` | ECM-45 | A parcel of another shop: 404 |

- ECM-44: tabs with counts, cards with goods, amount to collect and deadline, most urgent first, search by number or receiver,
  the way between Sản phẩm and Đơn hàng at the top of both lists.
- ECM-45: goods to pack, receiver, amount to collect, expected income, timeline, hand over and cancel with a sheet each.
- Data: `app/DesignOrders.php`, 38 orders, fixed seed, goods taken from the clothes of `DesignProducts`. Deadlines:
  `app/Handover.php`. States, actions and search: `resources/js/seller/orders.ts`, without React.

## Start, stop, test

On the PC in `/opt/ecm/ui-ecm37-orders`, a copy of this branch. The override file is outside git, in `../ui-ecm37-orders-local`:

    name: ui-ecm37-orders
    services:
      preview: {image: ecm-dev/ui-ecm37-orders-site, ports: !override ["100.73.139.102:3011:8080"]}
      seller-test-php: {image: ecm-dev/ui-ecm37-orders-php}
      seller-test-site: {image: ecm-dev/ui-ecm37-orders-site}
      seller-test-design: {image: ecm-dev/ui-ecm37-orders-site}
    networks: {seller-test: {name: ui-ecm37-orders-test}}

    dc() { docker compose -f tests/compose.yaml -f docs/ui-preview/compose.yaml -f ../ui-ecm37-orders-local/override.yaml "$@"; }
    dc up -d --build --wait preview      # stop: dc rm -sf preview
    dc run --rm seller-test-npm npm ci && dc run --rm seller-test-npm npm run check
    dc run --rm seller-test-php composer check
    dc run --rm --build seller-test-browser

The full output of every run is in `../ui-ecm37-orders-local/logs`.

## Numbers

| Check | Result |
|---|---|
| `npm run check` | clean; 17 tests pass, 4 new |
| `composer check` | Pint and PHPStan clean; 90 tests, about 1,530 assertions pass (the older timing tests vary), 15 tests new |
| Browser, Chromium, production image | 17 tests pass, 6 new; six runs in a row |
| axe, all rules | 0 findings in the 24 new checks, 390 and 1280 px, also with both sheets open and with the error shown |
| CSP violations, console errors and warnings | 0. The policy is unchanged. 0 `<style>` elements after a sheet was used |
| Touch targets below 44 px, text of fields below 16 px at 390 px | none on list, order and cancel sheet |
| Keyboard only | cancelling an order works from the button to the result |
| The first commit on its own | `npm run check` and `composer check` pass |

JavaScript of each page, built files with gzip, the numbers of the budget test (limit 150 kB):

| Page | Before | After |
|---|---|---|
| Start page `/` | 113.3 kB | 114.6 kB |
| Product detail | 113.0 kB | 114.2 kB |
| Product list | 147.3 kB | 135.5 kB |
| Product form | 146.5 kB | 129.3 kB |
| Order list | | 134.4 kB |
| Order | | 125.1 kB |
| Admin, review queue | 112.6 kB | 113.5 kB |

Over the network, first visit: product list 151.5 kB (157.1 before), form 145.2 kB (156.3), orders 149.2 kB, order 138.4 kB. The
sheets come with the first tap. The price is more and smaller files: 14 to 18 per page instead of 6, which is why pages without a
sheet grew by about 1 kB.

## Changes to the product screens (ECM-36)

- The menu "…", the choice of the category and the message after sending are loaded on demand (`on-demand.ts`). They look and
  behave as before; the browser tests of ECM-36 pass unchanged. The form was changed too, because the new split of the files had
  brought it to 149.7 kB.
- The product list has a link to the orders where the phone showed "Kênh người bán". Both lists use the frame `ListPage.tsx`.
- `PagesTest::pages()` has the two new pages, `DesignTest` their addresses. No existing test was weakened. No new package or
  token, no change under `.github`.

## Decisions where the brief was silent

- *Working days* are Monday to Friday without 1/1, 30/4, 1/5 and 2/9. The day of the order does not count, the last day counts until
  midnight in Vietnam. **Tết, Hùng Kings and the second day of 2/9 are missing**, because they change every year.
- *Nearly late* means that the last day has begun. *Late* names the missed day and the day on which the order cancels itself.
- *The clock stands still* at 15:00 on 25/12/2026. With the real one every order would be late within days. The list says so.
- *Handing over asks first.* It cannot be taken back, and the button is next to "Huỷ đơn".
- *Reasons to cancel:* five fixed ones, no free text. The buyer sees the reason.
- *Changes* are known to both pages until a reload, so the order moves to its new tab.
- *Phone number* in the list: `09xx xxx 123`. All invented numbers are 0900 000 xxx, so that nobody real is called.
- *Never "collected"*: a delivered order says that the money waits for the reconciliation, as in section 4.6.
- *Order that came back:* the shop pays the freight there and back, at most 40.000 ₫. The way back costs half, as in the example of 4.6.
- *Other tabs* are sorted by the last change. The default tab is Chờ giao hãng. The whole card opens the order.
- *Red* is also used for "late" and for a failed delivery, as the product list does for a rejected product.
- *Wards* are from the division of July 2025 (xaydungchinhsach.chinhphu.vn, vietnam34.com); streets are invented.

## Not proven

- A real phone, Safari, a screen reader.
- A second try after a sheet failed to load: the message is tested, whether each browser asks again is not.
- `ci.yml` has not run on GitHub.
- The working days of the buyer screens (`don-mua/orders.ts` in storefront-web) know no public holidays, so around 1/1 the two sites can
  name different days. Goods, variants, amounts, address and time of the example are the same in both.
- The one failed PHPUnit run of ECM-36 did not come back: 7 complete runs passed. The runs that failed on the way were a wrong assertion
  in a new test, and pages that were not built yet.
