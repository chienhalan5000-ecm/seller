#!/usr/bin/env bash
# The two images of a deploy do what the PHP tests cannot see, because those run in the stage `dev`: the migrate image migrates an
# empty database, and the production image has what the worker needs. After `docker compose -f tests/compose.yaml build seller-test-site`.
set -euo pipefail
cd "$(dirname "$0")/.."
docker build -q --target migrate -t ecm-dev/seller-test-migrate . >/dev/null
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
chmod 755 "$folder"
docker compose -f tests/compose.yaml run --rm -T seller-test-php \
  php -r 'require "vendor/autoload.php"; echo (new Tests\TestDatabase(migrated: false))->url("migrate");' </dev/null > "$folder/dsn"
docker run --rm --network ecm-dev-seller-test -v "$folder:/run/secrets:ro" -e DATABASE_URL_FILE=/run/secrets/dsn ecm-dev/seller-test-migrate
docker run --rm --entrypoint php ecm-dev/seller-test-site -r 'new RdKafka\Conf; echo "rdkafka ", phpversion("rdkafka"), PHP_EOL;'
