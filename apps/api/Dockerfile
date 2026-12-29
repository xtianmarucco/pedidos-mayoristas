# syntax=docker/dockerfile:1
# Production image for @pedidos/api. Build context: repository root
#   docker build -f apps/api/Dockerfile .
# Node 24 matches CI and the root `engines`; pnpm comes from the root `packageManager` via corepack.

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV PATH=$PNPM_HOME:$PATH
# Prisma's schema engine (used by `prisma migrate deploy`) needs OpenSSL.
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack enable && corepack install

# Build: all API workspace dependencies (dev included), then shared -> api (Prisma client generated
# by the API `postinstall`).
FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@pedidos/api..." --store-dir /pnpm/store
RUN pnpm --filter "@pedidos/api..." run build

# Production dependencies only. The API `postinstall` (`prisma generate`) runs here too, so the schema
# and config are copied; its output is unused (the generated client comes from the build stage).
FROM base AS prod-deps
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter "@pedidos/api..." --store-dir /pnpm/store

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PORT=3000 \
    PRISMA_HIDE_UPDATE_MESSAGE=1
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=prod-deps --chown=node:node /app/packages/shared/node_modules ./packages/shared/node_modules
# `@pedidos/shared` resolves to its built `dist` at runtime (default export condition).
COPY --from=build --chown=node:node /app/packages/shared/package.json ./packages/shared/
COPY --from=build --chown=node:node /app/packages/shared/dist ./packages/shared/dist
WORKDIR /app/apps/api
COPY --from=build --chown=node:node /app/apps/api/package.json /app/apps/api/prisma.config.ts ./
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
# Migrations, schema and the seed (sources + CSV data) for `prisma migrate deploy` / `prisma db seed`.
COPY --from=build --chown=node:node /app/apps/api/prisma ./prisma
# The seed runs from TypeScript through tsx and imports the Prisma client sources.
COPY --from=build --chown=node:node /app/apps/api/src ./src
COPY --chown=node:node apps/api/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
ENV PATH=/app/apps/api/node_modules/.bin:$PATH
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/server.js"]
