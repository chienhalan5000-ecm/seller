# seller

Owns shops and their approval, and serves the seller centre and the admin pages. Laravel 13 on PHP 8.5, served by
FrankenPHP, with PostgreSQL and events through an outbox table. Today it is a skeleton: readiness and the sample
`POST /dev/ping`, which goes away with the first real event. The pages (Inertia and React, ADR 0016) come next. Why each
tool was chosen and what was measured is in [RESULTS.md](RESULTS.md).

## Run and test

Everything runs in containers on the PC, in `/opt/ecm/seller`. Nothing needs PHP on the host. Compose may warn about
orphan containers of other services; ignore it and never add `--remove-orphans`.

    phpc() { docker compose -f tests/compose.yaml run --rm seller-test-php "$@"; }
    phpc composer install
    phpc composer check         # what CI runs: Pint, PHPStan, PHPUnit; about 45 s
    phpc composer format        # fix the formatting
    phpc vendor/bin/phpunit --testsuite feature    # the fast half, 1 s
    docker compose -f tests/compose.yaml rm -sfv seller-test-postgres    # when you are done

Start it on the shared dev stack, from `/opt/ecm/compose`:

    docker compose -f compose.yaml -f services/seller.yaml --profile seller up -d --build --wait seller

It listens on `http://seller:8080` inside the network `ecm-dev`. Traces are in Jaeger, http://100.73.139.102:16686.

## Layout

The usual Laravel folders. What is special here:

    app/Outbox.php                       publish an event
    app/Http/Problem.php                 every error as application/problem+json
    app/Http/Requests/ApiRequest.php     base of all form requests; refuses unknown fields and query parameters
    app/Http/Middleware/TraceRequest.php, app/Providers/TracingServiceProvider.php, app/Tracing/    OpenTelemetry
    app/Logging/JsonFormatter.php        the log format
    app/Console/Commands/StartCommand.php    checks the settings, then becomes the web server
    config/                              only what differs from the defaults of the framework
    db/migrations/                       dbmate, plain SQL, up and down. There are no Laravel migrations
    routes/api.php, routes/dev.php       without the prefix /api; dev.php is loaded only with APP_ENV=dev
    tests/Feature/                       inside PHPUnit, each test in a transaction that is rolled back
    tests/Server/                        against the real server as its own process
    Caddyfile, php.ini                   FrankenPHP: 5 threads, limits, /healthz, the way of a request body

## The way of a request

Browsers reach this service through Cloudflare Tunnel, not through the BFF. PHP has 5 threads, and it holds one while it
reads a body, so Caddy collects each body before it asks PHP:

    no body            :8080 -> PHP
    body below 10 kB   :8080 collects it -> socket php -> PHP
    larger, or chunked :8080 counts, at most 16 -> socket body collects it -> socket php -> PHP

- A body has 10 seconds and 1 MiB: 408 and 413. The 17th larger body at the same time gets 503. Files of sellers do not
  belong here, they go to R2.
- `$request->ip()` is the address of whoever connected to port 8080, so behind the tunnel it is `cloudflared`. Before you
  use a client address, configure `trustProxies` for that address only.
- `php` never gets a request with a body directly. A new `handle` for static files goes above `@without_body`, inside the
  site of port 8080.

## Add a feature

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
| `PORT` | default 8080 |

The container needs a writable `/tmp`. `GET /healthz` answers while the process runs, also when all threads are busy.
`GET /readyz` answers 503 when PostgreSQL does not answer within 2 seconds.
