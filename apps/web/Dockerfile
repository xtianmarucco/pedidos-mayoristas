# syntax=docker/dockerfile:1
# Production image for @pedidos/web: Vite static build served by nginx (unprivileged, port 8080).
# Build context: repository root
#   docker build -f apps/web/Dockerfile .
# The Vite alias bundles `@pedidos/shared` from its sources, so no shared build is needed.

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-bookworm-slim AS build
ENV PNPM_HOME=/pnpm \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV PATH=$PNPM_HOME:$PATH
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack enable && corepack install
COPY . .
# The root project is included for the shared TypeScript toolchain (`tsc --noEmit` runs first).
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@pedidos/web..." --filter pedidos-mayoristas \
      --store-dir /pnpm/store
RUN pnpm --filter @pedidos/web run build

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
# openssl hashes the basic auth password at start (docker-entrypoint.d/40-basic-auth.sh).
USER root
RUN apk add --no-cache openssl
USER 101
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --chmod=0755 apps/web/docker-entrypoint.d/40-basic-auth.sh /docker-entrypoint.d/40-basic-auth.sh
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=5 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
