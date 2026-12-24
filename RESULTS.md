# Results

Measured 2026-12-24 on the PC (16 vCPU, 15 GB RAM, Docker 29.8). Another session ran a search benchmark on the same machine
for part of the time, so times are rough.

The code is the Laravel skeleton of `catalog` at commit 3bd3aac, renamed. What was compared there was not measured again:
`git -C ../catalog show 3bd3aac:RESULTS.md`. New here is only how a request body reaches PHP.

| PHP | Laravel | FrankenPHP | Caddy inside it | PostgreSQL | PHPUnit | Larastan | Pint | dbmate |
|---|---|---|---|---|---|---|---|---|
| 8.5.14 | 13.49.0 | 1.14.2 | 2.11.9 | 18.7 | 13.5.5 | 3.16.0 | 1.33.0 | 2.39.0 |

`composer outdated --direct`: all direct dependencies are up to date. `composer audit`: no advisories.

## Tests

    $ composer check
    PASS  34 files            (Pint)
    [OK] No errors            (PHPStan, level 8)
    OK (50 tests, 462 assertions)   Time: 00:34

47 tests came from catalog, three are new, and one old test got a POST with a malformed path. The new test for slow bodies was
written first and ran against the old Caddyfile:

    1) Tests\Server\ServerTest::test_slow_bodies_do_not_keep_other_requests_waiting
    Failed asserting that 3.061929 is less than 0.5.

The commands of `ci.yml` ran on the PC in a clean copy. `actionlint` 1.7.12 accepts both workflows (1.7.7 is too old for
the YAML alias in `ci.yml`). The shared scan (`infra/ci/scan`) passes for the source and both images; without
`.github/scan/betterleaks-ignore` it finds exactly the three values listed there. It reports, without failing, 11 high findings
in the dbmate image that a newer version fixes. The outbox migration contains `infra/relay/schema/outbox.sql` byte for byte.

**Do the tests notice a defect?** Nine were made on purpose, one at a time, each with a full run. All turned a test red:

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

## Slow request bodies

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

Migrated and healthy after 8.5 s with `up -d --build --wait seller` and cached PHP extensions; no other container of the stack was recreated.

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

| Measured | Value |
|---|---|
| Image | 291 MB; migration image 136 MB |
| Start until healthy | 1.18 to 1.21 s in three starts, with one health check per second |
| Memory (`docker stats`), limit 256 MiB | 26 MiB before the first request, 71 MiB after 200 pings |
| `docker stop` | 0.21 to 0.24 s in three stops, exit code 0 |
| 20 drip clients on the stack | ping 15 ms, max 68 ms, all 202; the slow clients got 202 too |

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
- The limits of 10 kB, 16 places and 10 s come from memory, not from real requests of sellers. A bulk edit form may need more.
- Long load, and memory over days.
