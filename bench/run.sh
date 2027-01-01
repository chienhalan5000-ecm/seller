#!/usr/bin/env bash
# What the Kafka worker costs: size of the image with and without the extension, and memory of the worker in the limits of
# infra/compose/services/seller.yaml. On a machine with Docker, about 5 minutes, after the PHP tests of README.md ran once:
#   BENCH=<name> bench/run.sh IMAGE IMAGE_WITHOUT      writes bench/out/<date>-<name>-with-kafka.bench and -without-kafka.bench
# IMAGE is seller-test-site of this folder, IMAGE_WITHOUT the same built from commit 0353ae6, the last one without the worker.
# Compare them with compare.sh in labs/ of infra. Format and rules: labs/README.md there.
set -euo pipefail
cd "$(dirname "$0")/.."
[ $# -eq 2 ] || { sed -n 2,7p "$0"; exit 2; }
now() { TZ=Asia/Ho_Chi_Minh date "$1"; }
name=bench/out/$(now +%F)-${BENCH:-$(now +%H%M%S)}
php() { docker compose -f tests/compose.yaml run --rm -T seller-test-php "$@" </dev/null 2>/dev/null; }
mkdir -p bench/out
for file in "$name"-{with,without}-kafka.bench; do
  [ ! -e "$file" ] || { echo "$file exists, set BENCH to a new name" >&2; exit 1; }
  printf '%s\n' "# $(now '+%F %T') Vietnam time, load average before the run: $(cut -d' ' -f1-3 /proc/loadavg)" "lab: seller-worker" \
    "cpu: $(sed -n 's/^model name[^:]*: //p' /proc/cpuinfo | sed -n 1p), $(nproc) threads" "Unit total-B assume=exact better=lower" > "$file"
done

size() { # all files of the image, unpacked
  local container; container=$(docker create "$1")
  echo "BenchmarkImage/seller 1 $(docker export "$container" | wc -c) total-B"
  docker rm "$container" >/dev/null
}
size "$1" | tee -a "$name-with-kafka.bench"
size "$2" | tee -a "$name-without-kafka.bench"

secrets=$(mktemp -d)
trap 'docker rm -f seller-bench-worker seller-bench-collector >/dev/null 2>&1; rm -rf "$secrets"' EXIT
chmod 755 "$secrets"
php php bench/events.php database > "$secrets/dsn"
printf 'not-a-secret-only-for-tests' > "$secrets/kafka"
state() { docker inspect -f "{{.State.$1}}" seller-bench-worker; }
# Takes the traces and answers 200, so that the worker encodes and sends all of them.
docker run -d --name seller-bench-collector --network ecm-dev-seller-test -v "$PWD/bench/collector.php:/collector.php:ro" \
  ecm-dev/seller-test-php php -S 0.0.0.0:4318 /collector.php >/dev/null
memory() { # what docker stats shows: without the file cache that the kernel can drop
  local group; group=/sys/fs/cgroup/system.slice/docker-$(docker inspect -f '{{.Id}}' seller-bench-worker).scope
  echo "BenchmarkMemory/$1 1 $(($(cat "$group/memory.current") - $(awk '/^inactive_file/ {print $2}' "$group/memory.stat"))) rss-B"
}
for _ in 1 2 3; do
  docker run -d --name seller-bench-worker --network ecm-dev-seller-test --memory 128m --memory-swap 128m --read-only --cap-drop ALL \
    --security-opt no-new-privileges:true --tmpfs /tmp -v "$secrets:/run/secrets:ro" \
    -v "$PWD/bench/kafka.php:/app/config/kafka.php:ro" -v "$PWD/bench/StoreAPing.php:/app/app/StoreAPing.php:ro" \
    -e APP_ENV=dev -e SELLER_HOST=seller.ecm.test -e ADMIN_HOST=admin.ecm.test -e DATABASE_URL_FILE=/run/secrets/dsn \
    -e OTEL_SERVICE_NAME=seller-worker -e OTEL_EXPORTER_OTLP_ENDPOINT=http://seller-bench-collector:4318 \
    -e KAFKA_BROKERS=seller-test-kafka:9092 -e KAFKA_USERNAME=seller -e KAFKA_PASSWORD_FILE=/run/secrets/kafka \
    "$1" /usr/local/bin/php artisan app:worker >/dev/null
  sleep 30
  memory idle
  php php bench/events.php send 10000
  until [ "$(php php bench/events.php unfinished)" = 0 ]; do
    [ "$(state Running)" = true ] || { echo "# the worker ended too early, exit code $(state ExitCode), killed for memory: $(state OOMKilled)"; exit 1; }
    sleep 1
  done
  memory after_10000_events
  docker stop seller-bench-worker >/dev/null
  echo "# exit code, killed for memory: $(state ExitCode) $(state OOMKilled)"
  docker rm seller-bench-worker >/dev/null
done | tee -a "$name-with-kafka.bench"
echo "# batches of traces sent: $(docker logs seller-bench-collector 2>&1 | grep -c ' Accepted$')" | tee -a "$name-with-kafka.bench"
