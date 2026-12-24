# Results

Measured 2026-12-24 on the PC (16 vCPU, 15 GB RAM, Docker 29.8). Another session ran a search benchmark on the same machine
for part of the time, so times are rough.

The code is the Laravel skeleton of `catalog` at commit 3bd3aac, renamed. What was compared there was not measured again:
`git -C ../catalog show 3bd3aac:RESULTS.md`. New here are how a request body reaches PHP, and the pages.

| PHP | Laravel | FrankenPHP | Caddy inside it | PostgreSQL | PHPUnit | Larastan | Pint | dbmate |
|---|---|---|---|---|---|---|---|---|
| 8.5.14 | 13.49.0 | 1.14.2 | 2.11.9 | 18.7 | 13.5.5 | 3.16.0 | 1.33.0 | 2.39.0 |

| Inertia for Laravel | @inertiajs/react | React | Vite | laravel-vite-plugin | TypeScript | Tailwind CSS | Node.js, build only | Playwright | axe |
|---|---|---|---|---|---|---|---|---|---|
| 3.8.0 | 3.12.0 | 19.3.1 | 8.4.6 | 3.2.2 | 7.1.2 | 4.3.5 | 26.15.1 | 1.66.1 | 4.14.1 |

`composer outdated --direct` and `npm outdated`: all direct dependencies are up to date. `composer audit`: no advisories.
`npm audit`: `found 0 vulnerabilities`, 56 packages. The documentation of Inertia 3 and Laravel 13 was read on 2026-12-24;
where it was not exact, the source of the installed versions decided.

## Tests

    $ npm run check
    All matched files use Prettier code style!      Found 0 warnings and 0 errors.      (oxlint, then TypeScript)
    ℹ tests 4   ℹ pass 4   ℹ fail 0
    $ composer check
    PASS  46 files            (Pint)
    [OK] No errors            (PHPStan, level 8)
    OK (69 tests, 760 assertions)   Time: 00:39
    $ npm run test:browser
    ℹ tests 7   ℹ pass 7   ℹ fail 0

The browser test ran five times in a row without a failure, 5 to 6 s each, so it is in `ci.yml`.

The new tests were written first. The test for slow bodies ran against the old Caddyfile:

    1) Tests\Server\ServerTest::test_slow_bodies_do_not_keep_other_requests_waiting
    Failed asserting that 3.061929 is less than 0.5.

The PHP tests for the pages ran against the skeleton without pages, with an empty manifest in place of the built files:
69 tests, 20 red, among them

    PagesTest::test_a_page_needs_no_session...      Expected response status code [200] but received 404.
    SitesTest::test_answers_that_are_not_pages...   Failed asserting that two arrays are identical. (no policy)
    SettingsTest, both sites on one host            the process did not stop within 10 seconds

The tests of the built files and of the browser were written before the pages but first ran with them. That they can fail is
shown by the defects below.

The commands of `ci.yml` ran on the PC, in the containers of `tests/compose.yaml`. `actionlint` 1.7.12 accepts it. The
shared scan (`infra/ci/scan`) passes for the source and the service image; it reports, without failing, the known call of
`pcntl_exec`. The dbmate image did not change: 11 high findings that a newer version fixes, reported in the skeleton. The
outbox migration contains `infra/relay/schema/outbox.sql` byte for byte.

**Do the tests notice a defect?** For the pages 16 were made on purpose, one at a time. All turned a test red:

| Defect | What the test said |
|---|---|
| **A field that is not listed**, in one page | `+ 'product.internal_cost'` |
| A whole model as prop | the list of fields differs |
| A new prop shared with all pages | `+ 'user'`, on every page |
| **`'unsafe-inline'`** in `style-src` | the policy is not the expected text |
| **SSR on**, as the package has it | a request to the rendering server was sent |
| **An admin page in the seller bundle**, by import | names of the admin site in seller files |
| The same, by a wider search pattern in the entry | `ReviewQueue`, `admin/` |
| Pages on every host | 404 expected, and the list of pages |
| Two equal host names accepted | the process did not stop |
| The manifest is public | 200 instead of 404 |
| A missing file is cached for a year | `max-age` in a 404 |
| HTML is compressed | header `content-encoding` |
| Addresses with `http://` in the page | the text `http:` was found |
| The style element of Inertia is back | violations in all browser tests |
| A plain link in place of `<Link>` | the mark on `window` is gone |
| A failed visit is not handled | the error page does not appear |

The nine from the skeleton, each with a full run:

| Defect | What the test said |
|---|---|
| **Slow bodies back:** small bodies go straight to PHP | `3.002856 is less than 0.5` failed |
| The proxy passes small bodies on without collecting them | `3.003175 is less than 0.5` failed |
| Large bodies are not counted | the 17th was not refused |
| A late body gets the answer of the proxy | `HTTP/1.1 499` instead of 408 |
| PHP sees the socket as client address | `REMOTE_ADDR` differs |
| The proxy does not trust the `X-Forwarded` headers it gets | `127.0.0.1` instead of the client |
| Event named `catalog.dev.pinged` | wrong type in `outbox` |
| No row lock | wrong versions after parallel pings |
| The app role may write `schema_migrations` | no `42501` |

**Migrations** up, down and up on an empty throwaway database, by dbmate as `seller_migrate`:

    Applied: 20261224000001_protect_schema_migrations.sql, 20261224000002_outbox.sql, 20261224000003_dev_ping.sql
    Rolled back: 20261224000003_dev_ping.sql, 20261224000002_outbox.sql, 20261224000001_protect_schema_migrations.sql
    Applied: all three again          Applied: 3   Pending: 0

## Pages

Three sample pages with generated data: a list that filters in the browser and one product on the seller site, a review
queue on the admin site. Pictures:
[list](docs/seller-products-desktop.png), [phone](docs/seller-products-phone.png);
[product](docs/seller-product-desktop.png), [phone](docs/seller-product-phone.png);
[admin](docs/admin-review-desktop.png), [phone](docs/admin-review-phone.png);
[error page](docs/error-desktop.png).

**The policy of ADR 0016 holds with the production build**, without `unsafe-inline`, `unsafe-eval`, nonce or hash:

    default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; object-src 'none';
    base-uri 'none'; form-action 'self'; frame-ancestors 'none'

Checked in Chromium against the production image and again on the shared stack: rendering, the filter, a visit, going back,
the progress bar and a failed visit cause no violation, no console message, no request to another host and no axe finding
of any level. A control page adds an inline script, a style element, a style attribute and `eval`. All four are blocked and the
same listener reports them:

    script-src eval, script-src-elem inline, style-src-attr inline, style-src-elem inline

The visit keeps the document: a mark on `window` survives it and the way back, and there is one request for HTML in total.

| Known trouble spot | What happens |
|---|---|
| Progress bar of Inertia | Adds a `<style>` element, blocked. `includeCSS: false`, and the few rules are in `app.css`. It moves the bar through `element.style`, which the policy allows |
| Page data | `<script type="application/json">` is data, not code, so the policy does not apply. Inertia escapes `<` and `>` in it |
| Preload helper of Vite | Adds `<link>` elements to our own files, allowed |
| `Vite::prefetch()` of Laravel | Writes an inline script. Not used |
| Error dialog of Inertia | Adds a `<style>` element, blocked, and works without it. See "Errors" |

Caddy sets the policy on every answer, also on its own errors and when PHP fails. A nonce would need PHP for that, and a new one
in each answer.

**What the browser downloads**, cache off, bytes on the wire with headers, zstd or gzip as Chromium asks:

| | Requests | All | JavaScript | HTML or JSON | CSS |
|---|---|---|---|---|---|
| Seller, list as first page | 8 | 127.7 kB | 121.7 kB in 6 files | 2.6 kB | 3.4 kB |
| Seller, visit from the list to a product | 2 | 1.8 kB | 1.0 kB in 1 file | 0.8 kB | |
| Admin, first page | 7 | 126.1 kB | 120.5 kB in 5 files | 2.2 kB | 3.4 kB |

| JavaScript a page needs, from the built files | Files | Raw | gzip |
|---|---|---|---|
| Seller `Products` | 6 | 362,254 | 113,099 |
| Seller `ProductDetail` | 6 | 361,274 | 112,726 |
| Admin `ReviewQueue` | 5 | 360,698 | 112,406 |

Almost all of it is one shared file. Built alone, React is 67 kB with gzip, and React with Inertia 110 kB. **Our own code
is about 3 kB**; each page is its own file of about 1 kB. A test fails above 150 kB with gzip.

**Two sites.** `seller.tsx` and `admin.tsx` each know only their own pages. A test follows the manifest from each entry and finds no
name, path or text of the other site. **This is no protection:** all built files are public under both host names, and whoever
knows or guesses the name of an admin file can read it. Only the rights check in Laravel protects data. The manifest, which
lists all names, is not served. Asset addresses have no host, because behind the tunnel PHP would write `http://` and
the browser would block the files. The same goes for the reload that Inertia asks for after a release.

**Props.** The test puts a phone number and an internal cost into every product, calls each page as document and as Inertia visit,
and compares the complete list of fields. The one shared prop is `errors`, which the package adds for forms; it is empty.
A page that is missing in the test fails it too.

**SSR** is off in `config/inertia.php` as a fixed value, not as `INERTIA_SSR_ENABLED=false`: a variable can be forgotten or
changed. All PHP tests run with `INERTIA_SSR_ENABLED=true` to show that it has no effect. The DevTools of the package, which write
requests to disk, are off the same way.

**No Node.js in the image.** `docker export | tar -t` lists 10,090 entries, and none is called `node`, `npm`, `npx` or
`node_modules`. `ci.yml` repeats this check.

**Files.** Caddy answers `/build/assets/*` without PHP: `public, max-age=31536000, immutable` for a file that exists, and a 404
without it for one that does not. They are compressed for each request; the large file takes 5 to 6 ms, 1 ms uncompressed. A
browser asks once per release, so files compressed in advance are not worth a build step now.

**HTML and JSON are not compressed here.** An answer with a secret and with text chosen by an attacker can show the secret through
its compressed size (BREACH), and Inertia repeats the address of the page, with its query, in each answer. Today a page
has 2.1 kB and a visit 1.0 kB, so nothing is lost. **But Cloudflare compresses HTML and JSON by itself**
([documentation](https://developers.cloudflare.com/speed/optimization/content/compression/)) unless the answer has
`no-transform`. ECM-6 has to decide with the login: with `SameSite` cookies and no token in the page, compressing is reasonable.

**Errors.** A client that names `text/html` gets a page with a text in Vietnamese and the trace id, without JavaScript. Every
other client still gets problem+json, also on the hosts of the sites. A failed visit by link opens its address again, so it
ends on the same page. Not covered: errors that Caddy answers before PHP, such as 503 when no thread is free, are still JSON. A
failed form shows the error page in the dialog of Inertia, tried by hand with a link: readable, and the page behind it stays.
A lost connection shows nothing.

**No session.** Inertia looks for one in every answer (flash data, `clearHistory`, validation errors) and works without it. The
routes do not use the group `web`, which starts a session and needs `APP_KEY`. ECM-6 needs one for login, CSRF and
form errors. `app/Http/Problem.php` turns a validation error into problem+json, while a form of Inertia expects a redirect with
the errors in the session, so that has to change too.

**Choices**

- *No `@inertiajs/vite`:* finding the pages is five lines in `start.tsx`, and the rest of the plugin is for SSR.
- *No `@vitejs/plugin-react`:* Vite compiles JSX itself. The plugin is for hot reload, which adds an inline script and needs a looser
  policy, so there is no Vite server for development. A build takes 0.3 s.
- *`laravel-vite-plugin` and `@tailwindcss/vite`* are the only tools that `storefront-web` does not have, besides Vite.
- *Pages first, then PHP tests.* The PHP tests read the real manifest, so they check what is delivered. With `withoutVite()`
  they would not need it but also not notice a wrong file name. Without `public/build` they stop with a clear message.
- *Templates are compiled in the image*, because the root file system is read-only.

## Slow request bodies

This was measured before the pages existed. With them, on the shared stack, 20 clients sent 100 bytes, one every 0.1 s, to a page, a
file and the ping, for 15 s. The list took 8 ms (max 12), the large file 6 ms (max 13), the ping 35 ms (max 78), and all
answers were 200 or 202. A file never uses a thread of PHP.

PHP holds one of its 5 threads while it reads a body. `seller` is not behind the BFF, so nothing in our own network collects
the body first. Each run: the production image, 256 MiB, 2 CPUs, its own database, slow clients that come back as soon as they
are cut off, and one normal request of each kind every 0.2 s for 15 s. "Drip" sends 100 bytes, one every 0.1 s. "Stall" sends
1 MB except the last byte and then waits. Times are of the drip runs; the stall runs were similar, only option 1 was worse. All
options had `read_body 10s`.

| 20 slow clients | `GET /readyz` median / max | ping median / max | Memory peak, drip / stall |
|---|---|---|---|
| **before**: skeleton, `read_body 3s` | 2839 / 2883 ms | 2840 / 2886 ms | 61 / 67 MiB |
| 1. idle limit and minimum rate, `read_body_idle 1s 1024` | drip 907 / 910 ms; stall: only 503 | the same | 62 / 64 MiB |
| 2. `{http.request.body}` read before `php` | 8 / 14 ms | 12 / 28 ms | 59 / 126 MiB |
| 3. proxy to a socket with `request_buffers` | 10 / 16 ms | 13 / 25 ms | 61 / 112 MiB |
| **4. chosen**: as 3, large bodies counted | 8 / 48 ms | 12 / 41 ms | 73 / 111 MiB |

`/healthz` answered within 22 ms in all of these runs. More clients than 20:

| Slow clients | 2 and 3, no count | 4, chosen |
|---|---|---|
| 100 with 1 MB | **out of memory, the container is killed** | not run in the final form, see 300 |
| 300 with 1 MB | out of memory, killed | ping 14 / 39 ms, all 202; peak 116 MiB |
| 300 drip | ping 12 / 24 ms (option 3) | ping 13 ms, max 1.1 s when all 300 complete at once |
| 2000 with 10 kB | not tried | ping 11 / 320 ms; peak 242 of 256 MiB (skeleton: 204) |
| 3000 with 10 kB | not tried | out of memory, killed; the skeleton is killed too |

With 5 threads that each hold 28 MB in PHP and 16 bodies of 1 MB at the same time, the peak was 219 and 229 MiB of 256 in two runs.

**Why this one**

- *Option 1* is the smallest change, one line, and does not work: a client that keeps the rate, or comes back, still
  holds a thread. More threads only raise the number of clients that are needed, and each thread is a database connection.
- *Option 2* has no proxy, but it is a side effect of a placeholder and not a documented function. In the source of Caddy
  2.11.9 (`replacer.go`) a read error is ignored there, so PHP can take a chunked body that was cut off for a complete one.
- *Option 3* is documented, and the documentation warns about memory. One hundred clients with 1 MB proved it.
- *Option 4* sends bodies below 10 kB, which cost less than their connection, through one proxy without a count. Larger or
  chunked ones pass a proxy that lets 16 through at a time. A first form counted every body, 32 at a time, and
  then 300 slow clients with 100 bytes got every POST refused. Requests without a body do not use a proxy at all.
- Caddy counts a request only after it has collected the body. That is why counting and collecting need two proxies.
- `request_buffers unlimited` logs a warning at every start, so it is 2 MiB; `max_size` stops a body at 1 MiB before that.
- `ulimit nofile 1024` against the 3000 clients kept the process alive but blocked everything for 20 s. Not used.
- nginx in front was not tried. It can write bodies to disk, but it is a second container and image.

**What else was checked**, skeleton against now:

| | Before | Now |
|---|---|---|
| Ping, 1 client, 45 bytes / 20 kB, median | 9.8 to 10.3 / 9.4 to 10.2 ms | 10.5 to 10.7 / 11.0 to 11.2 ms |
| Ping, 5 clients, per second | 265 to 272 | 250 to 254 |
| Malformed path `/..%2f..%2fetc/passwd`, GET and POST | 400 problem+json | the same |
| Path `/%zz` | 400 in plain text, from the Go server before Caddy | the same |
| No free thread for 3 s | 503 problem+json | the same |
| Body that never completes | 408 after 3 s | 408 after 10 s, problem+json |
| More than 1 MiB with `Content-Length` | 413 from Laravel | 413 from Caddy, no `trace_id` |
| More than 1 MiB, chunked | **202, the limit did not apply** | 413 |
| Header `Incremental: ?1` with a body | 202 | 501 problem+json, Caddy refuses to collect it |
| `traceparent`, host, path, address, `Cf-Connecting-Ip` in PHP | | the same with and without a body, tested |
| `X-Forwarded-For` in PHP | as sent | with a body, the address of the peer is added at the end |

With a body PHP also gets `Via`, `X-Peer`, `Accept-Encoding: gzip` and `X-Forwarded-Host`, and `REMOTE_PORT` is empty.

`read_body` went from 3 s to 10 s, because a slow client no longer costs a thread: 1 MiB in 10 s needs 0.84 Mbit/s.

**Two costs of the choice**

- **A body that is still arriving at SIGTERM is lost.** All listeners of Caddy close at once, also the inner sockets, so the client
  gets 502 instead of 202. PHP never saw the request, so sending it again is safe. A request that PHP already has is
  finished, as before. With clients that never complete, the stop takes 8.3 s instead of 3.0 s, exit code 0.
- Sixteen clients that send large bodies slowly make other bodies above 10 kB fail with 503. Everything else keeps working. A
  client that does not read while it sends sees a closed connection instead of the 503 or 413.

## On the shared stack

Migrated and healthy after 4.2 s with `up -d --build --wait seller` and cached layers; no other container of the stack was
recreated. The browser test passes against it. The host names are `seller.ecm.test` and `admin.ecm.test`, without DNS.

    $ POST http://seller:8080/dev/ping {"id":"60577893-..."}
    202 {"id":"60577893-9e50-4836-bb4d-26b9b3154d3b","version":2}

    outbox 2 | seller.dev.pinged | 60577893-... | 2 | {"id": "60577893-...", "version": 2}
             | 00-d9731a6f0aaa80d8772615edb4f08bfa-00b2bb45f34c6ad1-03 | published_at: empty

    $ GET http://jaeger:16686/api/traces/d9731a6f0aaa80d8772615edb4f08bfa
    00b2bb45f34c6ad1 parent -                seller POST /dev/ping   12.6ms  http.route=/dev/ping status 202
    b7ff1ace23bccb9f parent 00b2bb45f34c6ad1 seller INSERT dev_ping   0.8ms  db.namespace=seller_db
    315b7c8d2caf8655 parent 00b2bb45f34c6ad1 seller SELECT dev_ping   0.7ms
    9adc591115a937d9 parent 00b2bb45f34c6ad1 seller UPDATE dev_ping   0.3ms
    70e7ead723bb9669 parent 00b2bb45f34c6ad1 seller INSERT outbox     0.9ms

**The outbox rows stay unpublished.** The relay reads only the databases in `compose/relay-sources.json`, today pricing and
catalog.

200 pings of one new id, 20 at a time: 200 answers 202, slowest 0.11 s; versions 1 to 200 without a gap and in outbox order.

| Measured with the pages | Value |
|---|---|
| Image | 292 MB, before the pages 291; migration image 136 MB |
| Start until healthy | 1.25 to 1.27 s in three starts, with one health check per second |
| Memory (`docker stats`), limit 256 MiB | 27 MiB before the first request, 61 MiB after 200 pings, 69 to 89 MiB after 2000 pages with 5 clients |
| `docker stop` | 0.25 to 0.33 s in three stops, exit code 0 |
| Page, one client, median | 9 ms as HTML and as JSON; the first one after a start 314 ms |
| Pages per second, 5 clients | 390 and 575 in two runs, none failed |

## Taken over from catalog

Short reasons; the numbers are in the file named at the top.

- **FrankenPHP in classic mode, not Octane.** Octane was twice as fast, but static variables, `ini_set` and database session
  settings of one user were visible to the next. In `seller` that would show one shop the data of another.
- **Not php-fpm with nginx.** Similar speed, but two containers and HTML error pages. nginx would have collected the bodies.
- **No config or route cache.** It gave 2 to 14 %, and would freeze `APP_ENV` in the image.
- **Tracing by hand**, about 100 lines: 261 requests per second against 70 with the automatic packages, which also record
  addresses and SQL text. After a failed export the service pauses sending for 30 s.
- **PHPUnit, not Pest:** 29 packages instead of 45.
- **PHP 8.5.** The reason in catalog was an extension that `seller` does not have. 8.6 was not tried here.

## Not proven

- **Whether Cloudflare Tunnel collects a body before it sends it to `seller`.** The tunnel must not be changed now. The service does
  not depend on it.
- How a browser sees a 503 or 413 through the tunnel while it still sends.
- A flood of connections: about 3000 at once kill the container. That limit belongs in front of the service.
- The way through the relay and Kafka to a consumer.
- `ci.yml` and `security.yml` have not run on GitHub.
- The pages in Safari and Firefox, on real phones, and with a screen reader. axe finds only part of the problems.
- The pages behind Cloudflare and https. Some of its functions add scripts that the policy blocks, for example Rocket Loader,
  email obfuscation and Web Analytics; they have to be off for these hosts.
- How the size grows with real pages. ADR 0016 asks for a new look at the numbers with the first bulk edit page.
- Page data stays in the history of the browser after a logout. Inertia can encrypt it (`history.encrypt`); ECM-6 decides.
- The limits of 10 kB, 16 places and 10 s come from memory, not from real requests of sellers. A bulk edit form may need more.
- Long load, and memory over days.
