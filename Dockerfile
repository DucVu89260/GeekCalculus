# Cloud image (Railway): Vue interface, Laravel API and section engine behind one address.
# One origin keeps the session cookie first-party, which phone browsers require.
# Setup steps: structural-platform/docker/cloud/README.md. Local work uses structural-platform/compose.yaml.
FROM node:24-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20 AS web
WORKDIR /src/frontend/vue
COPY structural-platform/frontend/vue/package.json structural-platform/frontend/vue/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY structural-platform /src
RUN npm run build && node ../../scripts/build-section-properties-core.cjs --target=engine

FROM dunglas/frankenphp:1-php8.4-trixie@sha256:51d70a261599592f30930de11aff2621e81853121349b7a0becea105ed46052f
RUN install-php-extensions pdo_pgsql pdo_sqlite zip opcache @composer \
    && apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv unzip \
    && rm -rf /var/lib/apt/lists/*
COPY --from=web /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY structural-platform/engineering/requirements-test.lock engineering/
COPY structural-platform/scripts/requirements-standard-source.txt scripts/
RUN python3 -m venv /opt/engine \
    && /opt/engine/bin/pip install --no-cache-dir -r engineering/requirements-test.lock -r scripts/requirements-standard-source.txt
COPY structural-platform/backend/laravel/composer.json structural-platform/backend/laravel/composer.lock backend/laravel/
RUN composer install -d backend/laravel --no-dev --no-interaction --no-progress --prefer-dist --no-scripts --no-autoloader
COPY structural-platform/backend backend
COPY structural-platform/database database
COPY structural-platform/scripts scripts
COPY structural-platform/section-properties section-properties
COPY structural-platform/standards standards
COPY structural-platform/engineering engineering
COPY structural-platform/docker/cloud docker/cloud
COPY --from=web /src/engineering/structural_engine/sectional_properties/data engineering/structural_engine/sectional_properties/data
COPY --from=web /src/frontend/vue/dist web
RUN mkdir -p backend/laravel/bootstrap/cache backend/laravel/storage/app \
        backend/laravel/storage/framework/cache/data backend/laravel/storage/framework/sessions \
        backend/laravel/storage/framework/views backend/laravel/storage/logs \
    && composer dump-autoload -d backend/laravel --no-dev --optimize \
    && chown -R www-data:www-data backend/laravel/bootstrap/cache backend/laravel/storage \
    && cp docker/cloud/php.ini /usr/local/etc/php/conf.d/zz-geekcalculus.ini
ENV APP_NAME=GeekCalculus APP_ENV=production APP_DEBUG=false LOG_CHANNEL=stderr \
    SESSION_DRIVER=database CACHE_STORE=database QUEUE_CONNECTION=sync \
    SESSION_SECURE_COOKIE=true SECTION_ENGINE_URL=http://127.0.0.1:8001 \
    STANDARDS_PYTHON=/opt/engine/bin/python TRUSTED_PROXIES=* \
    XDG_CONFIG_HOME=/tmp/caddy XDG_DATA_HOME=/tmp/caddy
CMD ["sh", "/app/docker/cloud/start.sh"]
