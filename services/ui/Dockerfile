FROM node:22.14.0-alpine3.21 AS build
WORKDIR /app

COPY services/ui/package.json services/ui/package-lock.json ./
RUN npm ci

COPY services/ui/ ./
ENV VITE_ENABLE_MOCKS=false
RUN npm run build && rm -f dist/mockServiceWorker.js

FROM nginxinc/nginx-unprivileged:1.27.4-alpine3.21

USER root
# Pull patched Alpine packages (Trivy gate: brotli-libs / libssl3 / libcrypto3 CRITICAL CVEs).
RUN apk upgrade --no-cache
COPY --from=build /app/dist /usr/share/nginx/html
COPY services/ui/nginx/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY services/ui/docker-entrypoint.sh /docker-entrypoint.sh
RUN sed -i 's/\r$//' /docker-entrypoint.sh \
    && chmod 0755 /docker-entrypoint.sh \
    && chown -R 101:101 /usr/share/nginx/html /etc/nginx/conf.d /etc/nginx/templates

USER 101
EXPOSE 8000
ENTRYPOINT ["/docker-entrypoint.sh"]
