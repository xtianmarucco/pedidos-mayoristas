# Feature: dokploy-deploy-v1

## Objective

Make V1 of the wholesale order app deployable on the owner's Dokploy server as a Docker Compose application built from the private GitHub repository, with a step-by-step guide the owner follows in the Dokploy UI.

## Problem

The repository has no production artifacts: no Dockerfiles, no production compose file, and the only `docker-compose.yml` starts the development Postgres.

## Why

V1 is complete on `main` and the owner wants to start using it.

## Scope

- Production Docker images for the API (runs `prisma migrate deploy` on start) and the web (static build served by nginx, proxying `/api` to the API on the same domain).
- `docker-compose.prod.yml` for Dokploy: Postgres with a persistent volume, API, web, healthchecks, secrets only from environment variables.
- A one-off seed command for the first production load (customers, products, December 2026 price list).
- Local smoke test of the production stack.
- README deployment guide for the Dokploy UI (owner-driven).
- Site-wide HTTP basic auth in nginx (web and `/api`), credentials from `BASIC_AUTH_USER` / `BASIC_AUTH_PASSWORD`; added after the review found the unauthenticated API would expose customer personal data on a public domain.

Out of scope: touching the Dokploy server (option A chosen by the owner: no remote access), CI/CD auto-deploy, backups automation, real user authentication (V5).

## Constraints

- No remote operations: the agent never connects to Dokploy; the owner configures it.
- No secrets in the repository; example env file only with placeholders. Agent cannot read/create `.env`, `.env.local`, `.env.production`, `.env.development`, `.env.test` files.
- Customer seed data is personal data: images are built on the owner's server from the private repository; never push images to a public registry.
- Local verification must not touch the development Postgres container (`pedidos-mayoristas-db`, port 5435) or the `mantenimiento-equipos` containers.

## Acceptance criteria

- `docker compose -f docker-compose.prod.yml up --build` starts db, api and web healthy on a clean machine; migrations apply automatically.
- The seed command loads 109 customers, 71 products and the active December 2026 price list once, and is safe to re-run.
- Through the web container: the app loads, `/api/health` and `/api/customers?q=kiosco` work, an order can be created and its PDF downloaded.
- README explains the Dokploy steps (Compose app from GitHub, env vars, domain, first seed, updates, backups note).

## Delivery strategy

`ask-on-risk`. Forecast ~400–550 authored lines (Dockerfiles, nginx config, compose, scripts, docs).

## Tasks

- [x] D1 API production image (multi-stage pnpm build, shared built, Prisma client generated, `migrate deploy` entrypoint, non-root, healthcheck)
- [x] D2 Web production image (Vite build, nginx SPA fallback + `/api` proxy, asset caching)
- [x] D3 `docker-compose.prod.yml` + `.env.prod.example` + one-off seed service/command
- [x] D4 Local production smoke test + README Dokploy guide

## Progress / evidence

| Task | Route                                            | Commit  | Checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Review                             |
| ---- | ------------------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| D1   | delegated (writer trigger: 2+ non-trivial files) | af11770 | `docker build -f apps/api/Dockerfile .` OK first try; runs as `node` (uid 1000); `prisma`/`tsx` on PATH; seed CSVs and `@pedidos/shared` dist resolve; 865 MB disk / 189 MB content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | approved (review-f0bdd0bf5a8ffaa6) |
| D2   | delegated (writer trigger: 2+ non-trivial files) | af11770 | `docker build -f apps/web/Dockerfile .` OK; nginx-unprivileged (uid 101); 92.7 MB disk / 26.6 MB content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | approved (review-f0bdd0bf5a8ffaa6) |
| D3   | delegated (writer trigger: 2+ non-trivial files) | 65acbcf | `docker compose -f docker-compose.prod.yml --env-file .env.prod.example config -q` OK; smoke stack healthy (D4); `--profile seed run --rm seed` OK (migrate + seed, 0 new)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | approved (review-f0bdd0bf5a8ffaa6) |
| D4   | delegated (writer trigger: 2+ non-trivial files) | 15fd37a | Smoke `-p pedidos-prod-smoke` + override on 127.0.0.1:8088: db/api/web healthy; both migrations applied; `exec api prisma db seed` loaded 109 customers / 71 products / 71 price items, re-run created 0; `/` 200 SPA (index `no-cache`, `/assets/` immutable + gzip); deep link 200; `/api/health` 200; `/api/customers?q=kiosco` 16; `/api/products` 71; `POST /api/orders` (UUID `Idempotency-Key`, 2 items) 201 number 3261, replay 200; `GET /api/orders/1` 200; redeploy kept data (no pending migrations); API non-root (uid 1000), stops in 0.3 s; `down -v --rmi local`; dev DB orders 1 -> 1. RED/GREEN: first POST used a non-UUID key (400 `IDEMPOTENCY_KEY_INVALID`, test input error). Receipt PDF renders in the browser and was not exercised (no browser). Repo: install --frozen-lockfile, lint, typecheck, test (65+101+118), build, prettier pass | approved (review-f0bdd0bf5a8ffaa6) |

| R | inline (review correction) | 9d22773 (+ f161001 `.gitignore`) | Web image: no creds 401, wrong creds 401, good creds 200, `/healthz` 200 without creds, runs as uid 101, missing `BASIC_AUTH_*` aborts start (exit 2). Full smoke stack: `/api/health` 401 without creds, `{"status":"ok"}` with creds, kiosco 16, `/orders/new` 200, seed 109/71; torn down; dev DB orders 1 -> 1 | approved (high, granted; review-eddaca2605f44063 correction_required -> recovered as review-f0bdd0bf5a8ffaa6, 4 lenses, approved) |

Review: D1–D4 + correction approved together (lineage review-f0bdd0bf5a8ffaa6).

## Review follow-ups (non-blocking)

- [ ] G1 WARNING: migrations run on every API start with no pre-migration backup or rollback path (`apps/api/docker-entrypoint.sh`); take a `pg_dump` before deploying a release with migrations.
- [ ] G2 WARNING: no automated check of the production stack (the smoke test is manual).
- [ ] G3 Suggestions: reject placeholder `change-me` credentials at start; stronger htpasswd hash than apr1 (bcrypt needs `htpasswd`); validate `BASIC_AUTH_USER` has no `:`; seed CSVs with personal data are baked into the API image (never push it to a registry); README smoke-test curl uses unset variables; deduplicate healthchecks.

## Open assumptions

- Dokploy builds the images on the server from the GitHub repository (private) and exposes the web service through its Traefik with a domain chosen by the owner.
- Single-server deployment; Postgres runs inside the same compose project with a named volume.

## Decisions

- `prisma`, `dotenv` and `tsx` moved from devDependencies to dependencies of `@pedidos/api`: the runtime runs `prisma migrate deploy` on start, `prisma.config.ts` imports `dotenv`, and the seed runs as `tsx prisma/seed/seed.ts` (keeps one seed code path, no separate compiled seed).
- No `pnpm deploy` (pnpm 11 still needs `injectWorkspacePackages` or `--legacy`, and it copies files through ignore rules that drop `dist`): the runtime copies a `--prod` filtered install plus the built `dist` folders, keeping the workspace layout so `@pedidos/shared` resolves to its `dist`.
- Node 24 (`bookworm-slim`, matches CI and `engines`), pnpm from `packageManager` via corepack, OpenSSL installed for Prisma's schema engine.

## Next step

Owner follows the README "Deploy on Dokploy" guide (domain, Environment tab, first seed, backups).
