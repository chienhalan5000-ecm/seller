# PHP with FrankenPHP, the web server that runs PHP inside its own process.
FROM dunglas/frankenphp:1.14.2-php8.5.14-trixie@sha256:b4d48156eddb8f24b56b27f19d046745d2b27c7a576f2d762c31d02937361e93 AS php
RUN install-php-extensions pcntl pdo_pgsql protobuf-5.37.1
COPY php.ini /usr/local/etc/php/php.ini
WORKDIR /app

FROM php AS composer
RUN apt-get update && apt-get install -y --no-install-recommends git openssh-client unzip && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2.11.4@sha256:e9b7acaf51666397cca0df2e570b7e1bf01a3bb8154737244025b6e215baaa0e /usr/bin/composer /usr/local/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1 COMPOSER_HOME=/tmp/composer
# The package outbox is a private repo. Its deploy key can only read; it is there for `composer install` and in no layer.
COPY known_hosts /etc/ssh/ssh_known_hosts
ENV GIT_SSH_COMMAND="ssh -i /run/secrets/outbox_key -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes"

# Tools for development and CI. The repository is mounted at /app, see tests/compose.yaml.
FROM composer AS dev
COPY --from=amacneil/dbmate:2.39.0@sha256:cf738768465232029c7f74bf0512f8e7d3a50e074ee59dcdc36843b5916b46a4 /usr/local/bin/dbmate /usr/local/bin/dbmate

# The pages. Node.js is only in this stage.
FROM node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS pages
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY vite.config.ts ./
COPY resources resources
RUN npm run build

FROM composer AS build
COPY composer.json composer.lock ./
RUN --mount=type=secret,id=outbox_key,required=true \
  composer install --no-dev --no-interaction --no-progress --no-autoloader \
  && rm -r vendor/chienhalan5000-ecm/outbox/.git
COPY . .
# Also writes bootstrap/cache, the list of packages and providers. There is no config or route cache: it would freeze
# APP_ENV in the image and gave 2 to 14 % (RESULTS.md).
RUN composer dump-autoload --no-dev
# The root file system is read-only, so the templates are compiled here. Then only the web server needs these files.
RUN php artisan view:cache \
  && rm -r package.json package-lock.json .npmrc vite.config.ts resources/js resources/css resources/icon.svg

# The libraries that FrankenPHP, PHP and the extensions need, for a base image without a package manager.
FROM php AS libraries
RUN apt-get update && apt-get install -y --no-install-recommends libtree
RUN mkdir /libraries \
  && for file in /usr/local/bin/frankenphp /usr/local/bin/php $(find /usr/local/lib/php/extensions -name '*.so'); do \
    libtree -pv "$file"; \
  done | grep -oP '── \K/\S+(?= \[)' | sort -u | grep -vE '/(ld-linux-x86-64|libc|libm|libdl|librt|libpthread|libresolv)\.so' \
  | xargs -I{} cp {} /libraries/
# The binary may bind ports below 1024. With no-new-privileges the kernel then refuses to start it.
RUN setcap -r /usr/local/bin/frankenphp

# One-shot job: `docker build --target migrate`. Runs as seller_migrate before the service starts.
FROM amacneil/dbmate:2.39.0@sha256:cf738768465232029c7f74bf0512f8e7d3a50e074ee59dcdc36843b5916b46a4 AS migrate
COPY --from=build /app/vendor/chienhalan5000-ecm/outbox/migrate.sh /outbox/
COPY --from=build /app/vendor/chienhalan5000-ecm/outbox/migrations /outbox/migrations
COPY db/migrations /db/migrations
USER 10001:10001
ENTRYPOINT ["sh", "-ec", "DATABASE_URL=$(cat \"$DATABASE_URL_FILE\"); export DATABASE_URL; sh /outbox/migrate.sh; exec dbmate --no-dump-schema --migration-lock --migrations-dir /db/migrations migrate --strict"]

# No shell and no package manager. Needs a writable /tmp.
FROM gcr.io/distroless/base-debian13:nonroot@sha256:90ec1ffea069bc956aefca8e868eaf22db7126950e25fc63913c07a5c518ec75
COPY --from=libraries /libraries /usr/lib
COPY --from=libraries /usr/local/bin/frankenphp /usr/local/bin/php /usr/local/bin/
COPY --from=php /usr/local/lib/php/extensions /usr/local/lib/php/extensions
COPY --from=php /usr/local/etc/php /usr/local/etc/php
WORKDIR /app
COPY --from=build /app /app
COPY --from=pages /app/public/build public/build
USER 10001:10001
ENV XDG_CONFIG_HOME=/tmp XDG_DATA_HOME=/tmp
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --start-interval=1s \
  CMD ["php", "-n", "-r", "exit(@file_get_contents('http://127.0.0.1:8080/healthz') === false ? 1 : 0);"]
ENTRYPOINT ["php", "artisan", "app:start", "--"]
CMD ["/usr/local/bin/frankenphp", "run", "--config", "Caddyfile"]
