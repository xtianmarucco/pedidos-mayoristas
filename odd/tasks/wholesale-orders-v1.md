# Feature: wholesale-orders-v1

## Objective

Build V1 of the wholesale order app for Grido Barranqueras: pick a customer, pick products, save the order, and download a PDF receipt matching the reference receipt No. 3260.

## Problem

Wholesale receipts are built by hand in Excel (manual numbering, manual price recalculation, broken `#N/D` rows). There is no order history and no data model to grow into CRUD, filters, statuses, current accounts, or a customer portal.

## Why

A solid data model from V1 avoids painful migrations when the roadmap (V2 CRUD, V3 history/filters, V4 statuses + current account, V5 auth + customer portal) lands.

## Scope (V1)

- Seed customers (Clientes.xlsx, 109 rows), products and December 2026 price list (PDF), localities, payment methods, business profile.
- API: list/search customers, list products with active price, list payment methods, create/list/get orders.
- Web: 3-step order builder (customer, products, summary) and receipt PDF download.

Out of scope: CRUD screens, filters, status management, auth.

## Constraints

- Stack mirrors `mantenimiento-equipos`: pnpm monorepo, Express 5 + Prisma 7 + PostgreSQL, React 19 + Vite + Tailwind 4, Vitest.
- Hexagonal / screaming architecture per feature.
- Money stored as integer cents. Code in English; UI and receipt copy in Spanish.
- Pricing rule: the wholesale list price includes a 10% surcharge. Cash pays `round(list / 1.10)` to whole pesos; every other method pays list. The cash price can be applied manually as an exception per order (`priceMode`).

## Acceptance criteria

- Reference order 3260 (17 lines, cash price mode) totals exactly $432.900; the same order in list mode totals $476.190.
- New orders get sequential numbers starting at 3261, assigned transactionally.
- Orders snapshot customer and product data so receipts are immutable.
- The PDF receipt reproduces the layout of receipt 3260.

## Delivery strategy

`ask-on-risk`. Forecast exceeds ~400 authored lines; chain strategy to be asked before the first PR.

## Tasks

- [x] T1 Scaffold monorepo (pnpm, TS, ESLint/Prettier, Vitest, docker-compose Postgres, CI)
- [x] T2 Pricing domain in `packages/shared/src/pricing` (TDD with receipt 3260 cases)
- [x] T3 Prisma schema + initial migration
- [ ] T4 Seed data (customers, localities, categories, products, price list, payment methods, business profile)
- [ ] T5 API endpoints + integration tests
- [ ] T6 Web order builder
- [ ] T7 Receipt PDF with `@react-pdf/renderer`

## Progress / evidence

| Task | Route                                            | Commit                                | Checks                                                                                                                                                                                                                                                                                                                                                              | Review                                                                                               |
| ---- | ------------------------------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| T1   | delegated (writer trigger: 2+ non-trivial files) | a947042                               | install --frozen-lockfile, lint, typecheck, test (3 files / 3 tests), build, `docker compose config -q`: all pass                                                                                                                                                                                                                                                   | approved (high, granted; lineage review-6147461f4977d7d6, acknowledged)                              |
| T2   | delegated (writer trigger: 2+ non-trivial files) | aa7e73d                               | RED: 28/28 pricing tests failed against throwing stubs; GREEN: 28/28 pass; install --frozen-lockfile, lint, typecheck, test (30 tests), build, `docker compose config -q`: all pass                                                                                                                                                                                 | approved (same review as T1)                                                                         |
| T3   | delegated (writer trigger: 2+ non-trivial files) | a11fa42 (+ dc50db3 review correction) | RED: `test:int` failed (tables missing, 3 tests not run); `prisma validate` ok; `migrate dev` applied `20261229025330_init` (+10 hand-written CHECKs, empty drift probe); `migrate status` up to date; GREEN: `test:int` 3/3 pass, fixtures cleaned; install --frozen-lockfile, lint, typecheck, test (39 tests, int excluded), build, `prettier --check`: all pass | approved (medium, granted; lineage review-bdf5790572158f05; 1 correction: teardown scoped by suffix) |
| —    | inline (one mechanical file)                     | 2fd2969                               | `.atl/` ignored so the review preflight has no untracked files                                                                                                                                                                                                                                                                                                      | approved (same review as T1)                                                                         |

Reviewed boundary: dc50db3.

## Review follow-ups (non-blocking, from the T1+T2 review)

- [x] F1 `docker-compose.yml:8` default Postgres password does not match `.env.example` / `DATABASE_URL` (flagged by risk, readability, reliability and resilience lenses). Fixed: compose default password aligned with the root `.env.example` value supplied by the user (`.env*` files are not readable by the agent). `apps/api/.env.example` `DATABASE_URL` alignment pending user confirmation.
- [x] F2 `apps/api/src/server.ts` ignores `listen` errors and does not validate `PORT`. Fixed with `parsePort` (`apps/api/src/config.ts`, TDD: RED missing module, GREEN 9 new tests) and Express 5 listen-callback error handling.
- [ ] F3 `apps/web/vite.config.ts:9` dev proxy config flagged as unmatched with the API (verify when T5 adds routes).
- [ ] F4 Pricing overflow guards are untested; `DEFAULT_CASH_SURCHARGE_BPS` naming; dead test include in `packages/shared/tsconfig.json`.
- [ ] F5 Risk suggestions on `.github/workflows/ci.yml:8-14` and `pnpm-workspace.yaml:8-19` (release-age exclusions).
- [ ] F6 `apps/api/prisma/schema.prisma:58` WARNING: `business_profile_singleton_check (id = 1)` vs autoincrement id — T4 seed must insert id 1 explicitly (or drop the check).
- [ ] F7 Suggestions: prove CHECK constraints beyond quantity, test the listen-error path, `prisma.config.ts` empty-URL fallback.

## Open assumptions

- Local Postgres runs on host port 5435 (`POSTGRES_PORT`, bound to 127.0.0.1) so it coexists with the `mantenimiento-equipos` container on 5432.

- Postal codes per locality are seeded as known values and corrected in V2.
- Logo file pending from the user; text header fallback.

## Next step

T4 Seed data (customers, localities, categories, products, price list, payment methods, business profile).
