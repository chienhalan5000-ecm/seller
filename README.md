# seller

Owns shops and their approval, and serves the seller centre and the admin pages. Laravel 13 on PHP 8.5, served by
FrankenPHP, with PostgreSQL and events through an outbox table. The pages are React, connected to Laravel by Inertia
(ADR 0016). Today it is a skeleton: readiness, the sample `POST /dev/ping` and three sample pages with invented data. Why
each tool was chosen and what was measured is in [RESULTS.md](RESULTS.md).

## Run and test

Everything runs in containers on the PC, in `/opt/ecm/seller`. Nothing needs PHP or Node.js on the host. Compose may warn
about orphan containers of other services; ignore it and never add `--remove-orphans`. The pages come first, because the
PHP tests read the built files in `public/build`:

    npmc() { docker compose -f tests/compose.yaml run --rm seller-test-npm npm "$@"; }
    npmc ci
    npmc run check              # what CI runs: Prettier, oxlint, TypeScript, build, tests of the built files; 5 s
    npmc run format

    phpc() { docker compose -f tests/compose.yaml run --rm seller-test-php "$@"; }
    phpc composer install
    phpc composer check         # what CI runs: Pint, PHPStan, PHPUnit; about 45 s
    phpc composer format        # fix the formatting
    phpc vendor/bin/phpunit --testsuite feature    # the fast half, 1 s

    docker compose -f tests/compose.yaml up -d --build --wait seller-test-site    # the production image
    docker compose -f tests/compose.yaml run --rm seller-test-browser             # opens it in Chromium; 6 s
    docker compose -f tests/compose.yaml rm -sfv seller-test-postgres seller-test-kafka seller-test-site    # when you are done

Start it on the shared dev stack, from `/opt/ecm/compose`:

    docker compose -f compose.yaml -f services/seller.yaml --profile seller up -d --build --wait seller

It listens on `http://seller:8080` inside the network `ecm-dev`. Traces are in Jaeger, http://100.73.139.102:16686. The
pages answer only under the names of the two sites, which have no DNS yet. To see them, put
`127.0.0.1 seller.ecm.test admin.ecm.test` into the `hosts` file of your computer, open a tunnel, and go to
http://seller.ecm.test:8080. The address of the container is in `docker inspect ecm-dev-seller-1`.

    ssh -L 8080:<address of the container>:8080 root@100.73.139.102

## Layout

The usual Laravel folders. What is special here:

    app/Http/Site.php                    the two sites, seller and admin
    app/Http/Problem.php                 every error as application/problem+json
    app/Http/Requests/ApiRequest.php     base of all form requests; refuses unknown fields and query parameters
    app/Http/Middleware/TraceRequest.php, app/Providers/TracingServiceProvider.php, app/Tracing/    OpenTelemetry
    app/Logging/JsonFormatter.php        the log format
    app/Console/Commands/StartCommand.php    checks the settings, then becomes the web server or the worker
    app/Console/Commands/WorkerCommand.php   receives Kafka events
    config/                              only what differs from the defaults of the framework
    db/migrations/                       dbmate, plain SQL, up and down. There are no Laravel migrations
    routes/seller.php, routes/admin.php  the pages of each site, only under its host name
    routes/api.php, routes/dev.php       on every host, without the prefix /api; dev.php only with APP_ENV=dev
    resources/js/seller.tsx, admin.tsx   the entry of each site; its pages are in resources/js/<site>/pages
    resources/js/ui/                     components copied from shadcn/ui, only the parts in use
    resources/views/                     the HTML around the pages, and the error page
    tests/Feature/                       inside PHPUnit, each test in a transaction that is rolled back
    tests/Server/                        against the real server as its own process
    tests/js/, tests/browser/            the built files, and the production image in Chromium
    Caddyfile, php.ini                   FrankenPHP: 5 threads, limits, /healthz, the way of a request body

## The way of a request

Browsers reach this service through Cloudflare Tunnel, not through the BFF. PHP has 5 threads, and it holds one while it
reads a body, so Caddy collects each body before it asks PHP:

    /build/assets/     :8080 answers with the file, never PHP
    no body            :8080 -> PHP
    body below 10 kB   :8080 collects it -> socket php -> PHP
    larger, or chunked :8080 counts, at most 16 -> socket body collects it -> socket php -> PHP

- A body has 10 seconds and 1 MiB: 408 and 413. The 17th larger body at the same time gets 503. Files of sellers do not
  belong here, they go to R2.
- `$request->ip()` is the address of whoever connected to port 8080, so behind the tunnel it is `cloudflared`. Before you
  use a client address, configure `trustProxies` for that address only.
- `php` never gets a request with a body directly.

## The worker

`php artisan app:worker` receives the events of other services. It runs in a container of its own with the same image, `seller-worker` in
`infra/compose/services/seller.yaml`, so start both after every change: an old worker skips the event types that only the new code knows, and they do
not come again. The consumer is `Ecm\Inbox\Consumer` of the package [inbox](https://github.com/chienhalan5000-ecm/inbox); its README has the rules for a
handler. The topics are in `config/kafka.php`. To handle an event type:

1. A class with `__invoke(Event $event): bool`, which writes through `DB` or a model. It answers `false` when a newer version is already there.
   It may run twice, and the next event waits for it, so it never calls another service. Check the payload and throw `Unreadable` when it is wrong.
2. A line in `handlers` of `config/kafka.php`: event type => class.
3. A test like `tests/Feature/WorkerTest.php`, with the examples of the schema in the package `contracts`.

An event that fails 5 times goes to `seller.dlq`, with the log line `Event moved to the dead-letter topic`. Kafka lets the worker in only when
`infra/compose/tools/model.py` gives the user `seller` the topics, which is ECM-74. The worker writes `/tmp/worker-ready` every second while it is in its
group; the health check looks at the age of that file. What it costs: [bench/RESULTS.md](bench/RESULTS.md).

## Add a page

1. A line in `pages()` of `tests/Feature/PagesTest.php`: address, component, and every field the page may send. A page
   without a line there fails a test.
2. A route in `routes/<site>.php`, a controller that returns `Inertia::render('Name', [...])`, and
   `resources/js/<site>/pages/Name.tsx`. `ProductController` is the pattern. Link to other pages with `<Link>`.

Below `/thiet-ke` are the products (ECM-36) and the orders (ECM-44, ECM-45) as a clickable design with invented data. They exist
only with `APP_ENV=dev`. Components, tokens, decisions and the preview: [docs/ui-preview/RESULTS.md](docs/ui-preview/RESULTS.md),
for the orders [docs/ui-preview/RESULTS-orders.md](docs/ui-preview/RESULTS-orders.md),
for the desktop layout [docs/ui-preview/RESULTS-desktop.md](docs/ui-preview/RESULTS-desktop.md).

Rules for pages:

- **Props are public.** Everybody can read them in the browser, also what the page does not show. List each field with
  `only(...)` and never pass a model, a relation or `toArray()`. The same goes for a prop shared with all pages.
- **One markup for a phone and a desktop.** A list is a `<table>`; below 1024 px CSS makes cards of its rows and
  `useTable()` in `resources/js/seller/table.ts` gives them the roles of a list.
- **No inline code.** The policy in `Caddyfile` allows only files from this host. These do not work, and must not be made to
  work with `unsafe-inline`: `<style>`, a `style` attribute in HTML, `<script>` with code, `onclick`, `Vite::prefetch()`,
  files or images of another host. `style={{...}}` of React does work. Never use `dangerouslySetInnerHTML`.
- **A site is a host name**, not a permission. The files of both sites are public, and hiding a button protects nothing:
  the controller checks the rights in every request.
- **Errors:** `abort(404)` shows `resources/views/error.blade.php` to a browser and problem+json to every other client. A
  failed `<Link>` opens its address again and ends there too.
- There is no session, login or CSRF check yet, so no page may change data. ECM-6 adds them.

## The packages inbox and outbox

The table `processed_event`, its migrations and the Kafka consumer come from the package [inbox](https://github.com/chienhalan5000-ecm/inbox). The table
`outbox`, its migrations and `Ecm\Outbox\Outbox::add`, which publishes an event, come from the package
[outbox](https://github.com/chienhalan5000-ecm/outbox). Their migrations run before the ones in `db/migrations`, in the migrate image and in
the tests, and have lists of their own, `inbox_migrations` and `outbox_migrations`. Change them there and raise the version in `composer.json` here.

Composer reads these public repos over HTTPS, without a key or token.

## The package contracts

The schema of every event comes from the package [contracts](https://github.com/chienhalan5000-ecm/contracts), in `require-dev`, so the image
does not have it. Check the payload of each event against it with `opis/json-schema`, as `DevPingTest` does. Change a schema there
and raise the version here, never copy it.

## Add an API

1. A migration in `db/migrations`, named `<UTC time>_<what>.sql`. Never edit one that is on `main`. The app role can
   read and write every new table; revoke what it does not need.
2. A test in `tests/Feature` that calls the API and fails.
3. A route, a controller, a form request that extends `ApiRequest`, and a model. `DevPingController` is the pattern for
   a change that publishes an event.

Rules that are easy to miss:

- Schema: never `artisan migrate` or `RefreshDatabase`. Give a model its table with `#[Table]`.
- Events: in one `DB::transaction`, lock the row with `lockForUpdate`, change it, then call `Outbox::add` with the id of
  the stored row. The app role cannot read `outbox`, so `insertGetId` fails there.
- Errors: `abort(409, 'Text for the client')`. Any other exception becomes a 500 without details.
- Logs: `Log::error('What failed', ['order_id' => $id, 'exception' => $e])`. Never log a payload or personal data.
- Every request starts PHP from zero, with a new database connection. Nothing survives in static variables.
- Cache, queue, session and mail are not set up. The framework would use database tables that do not exist, so
  configure Redis first; `RESULTS.md` of `catalog` at commit 3bd3aac says what Redis refuses.
- `APP_ENV` is `dev` or `production`. `app()->isProduction()` works, `isLocal()` is always false. Test
  `app()->environment('dev')`.

## Settings

| Variable | Meaning |
|---|---|
| `APP_ENV` | `dev` or `production`. `/dev/ping` exists only in `dev` |
| `DATABASE_URL_FILE` | path of a file with the `postgres://` URL of `seller_app` |
| `OTEL_SERVICE_NAME`, `OTEL_EXPORTER_OTLP_ENDPOINT` | name in traces, and the collector, for example `http://otel-collector:4318` |
| `SELLER_HOST`, `ADMIN_HOST` | the host name of each site, in small letters, without scheme and port. They must differ |
| `PORT` | default 8080 |
| `KAFKA_BROKERS`, `KAFKA_USERNAME` | only for the worker, for example `kafka:9092` and `seller` |
| `KAFKA_PASSWORD_FILE` | only for the worker: path of a file with the password of that user |

Server-side rendering is off in `config/inertia.php`, and no variable turns it on. The container needs a writable `/tmp`. `GET /healthz` answers while the process runs, also when all threads are busy.
`GET /readyz` answers 503 when PostgreSQL does not answer within 2 seconds.
