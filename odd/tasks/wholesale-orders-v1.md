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

`ask-on-risk`; chain strategy chosen by the user: **feature-branch-chain**. Repository `xtianmarucco/pedidos-mayoristas` (made private; old `master`/`development` kept untouched, default branch now `main`).

| PR                           | Branch                                 | Base    | Commits                            | Size                                  |
| ---------------------------- | -------------------------------------- | ------- | ---------------------------------- | ------------------------------------- |
| #4 tracker (draft, no-merge) | `feat/wholesale-orders-v1`             | `main`  | tracker commit                     | —                                     |
| #5                           | `feat/wholesale-orders-v1-01-scaffold` | tracker | a947042                            | 4278 (568 authored), `size:exception` |
| #6                           | `feat/wholesale-orders-v1-02-pricing`  | 01      | aa7e73d..c57098d                   | 461, `size:exception`                 |
| #7                           | `feat/wholesale-orders-v1-03-schema`   | 02      | a11fa42..fdab1bd                   | 1898 (496 authored), `size:exception` |
| #8                           | `feat/wholesale-orders-v1-04-seed`     | 03      | 403c8eb..4305192                   | 1003 (818 authored), `size:exception` |
| #9                           | `feat/wholesale-orders-v1-05-read-api` | 04      | b250d11                            | 1032, `size:exception`                |
| #10                          | `feat/wholesale-orders-v1-06-orders`   | 05      | e303d9b..cc513f2 + this doc update | 1588, `size:exception`                |

**Update 2026-12-29:** the user merged `feat/wholesale-orders-v1-05-read-api` into `main` directly (#11, slices 01–05) and the intermediate PRs #5–#8 into their parents. With the user's approval the strategy switched to **stacked PRs to `main`**: tracker #4 and #9 closed as already landed, #10 (orders) retargeted to `main` (diff: e303d9b..HEAD only). T6/T7 continue on new branches stacked on `feat/wholesale-orders-v1-06-orders`, each PR targeting its parent and retargeted to `main` after the parent merges.

## Tasks

- [x] T1 Scaffold monorepo (pnpm, TS, ESLint/Prettier, Vitest, docker-compose Postgres, CI)
- [x] T2 Pricing domain in `packages/shared/src/pricing` (TDD with receipt 3260 cases)
- [x] T3 Prisma schema + initial migration
- [x] T4 Seed data (customers, localities, categories, products, price list, payment methods, business profile)
- [x] T5 API endpoints + integration tests
- [x] T6 Web order builder
- [ ] T7 Receipt PDF with `@react-pdf/renderer`

## Progress / evidence

| Task | Route                                            | Commit                                         | Checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Review                                                                                               |
| ---- | ------------------------------------------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| T1   | delegated (writer trigger: 2+ non-trivial files) | a947042                                        | install --frozen-lockfile, lint, typecheck, test (3 files / 3 tests), build, `docker compose config -q`: all pass                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | approved (high, granted; lineage review-6147461f4977d7d6, acknowledged)                              |
| T2   | delegated (writer trigger: 2+ non-trivial files) | aa7e73d                                        | RED: 28/28 pricing tests failed against throwing stubs; GREEN: 28/28 pass; install --frozen-lockfile, lint, typecheck, test (30 tests), build, `docker compose config -q`: all pass                                                                                                                                                                                                                                                                                                                                                                                                                                    | approved (same review as T1)                                                                         |
| T3   | delegated (writer trigger: 2+ non-trivial files) | a11fa42 (+ dc50db3 review correction)          | RED: `test:int` failed (tables missing, 3 tests not run); `prisma validate` ok; `migrate dev` applied `20261229025330_init` (+10 hand-written CHECKs, empty drift probe); `migrate status` up to date; GREEN: `test:int` 3/3 pass, fixtures cleaned; install --frozen-lockfile, lint, typecheck, test (39 tests, int excluded), build, `prettier --check`: all pass                                                                                                                                                                                                                                                    | approved (medium, granted; lineage review-bdf5790572158f05; 1 correction: teardown scoped by suffix) |
| T4   | delegated (writer trigger: 2+ non-trivial files) | 403c8eb                                        | RED: unit 1 file failed (`./parse.js` missing), int `seed.int.test.ts` failed (`./seed-database.js` missing); GREEN: seed unit 32/32, `test:int` 7/7; `pnpm db:seed` x2: identical counts (1 profile next 3261, 3 localities, 4 payment methods, 7 categories, 71 products, 1 active list, 71 items, 109 customers); receipt 3260 = 43290000 cash / 47619000 list cents; install --frozen-lockfile, lint, typecheck, test (42 api tests), build, `prettier --check`: all pass                                                                                                                                          | approved (medium, granted; lineage review-f33eda7f58aee103; no correction)                           |
| T5   | delegated (writer trigger: 2+ non-trivial files) | b250d11 (customers, products, payment methods) | RED: shared `common`/`customers` schema tests (missing module), api router tests (missing `test-support/in-memory`), then 4 customers tests 500 against the stale shared `dist` (runtime-import gap); GREEN: shared 47, api 52; int read endpoints 4/4                                                                                                                                                                                                                                                                                                                                                                 | approved (review-7499313c13fdc6a6)                                                                   |
| T5   | delegated (writer trigger: 2+ non-trivial files) | e303d9b (orders)                               | RED: shared `orders/schemas` (missing module), api `create-order`/`read-orders` (missing modules) + 9 orders router tests 404; GREEN: shared 62, api 79 unit/HTTP; `test:int` 16/16 incl. receipt 3260 = 43290000 (CURRENT_ACCOUNT + CASH override) / 47619000 (default LIST), 10 concurrent POSTs got 10 distinct consecutive numbers, 422 keeps the counter; DB after tests: 0 orders, nextOrderNumber 3261; smoke on built API (PORT=3100): /health, /customers?q=kiosco (16), /products (71), /payment-methods (4); install --frozen-lockfile, lint, typecheck, test, build, `prettier --check`: all pass          | approved (review-7499313c13fdc6a6)                                                                   |
| T6   | delegated (writer trigger: 2+ non-trivial files) | 25b789e (shell, api client, order list/detail) | RED: web `money`/`client` tests (missing modules), `OrderList`/`OrderDetail` (missing modules) + routes smoke (missing shell); GREEN: web 24 (es-AR Intl gives `$\u00a0432.900,00`, `formatMoney` drops the NBSP -> `$432.900,00`)                                                                                                                                                                                                                                                                                                                                                                                     | approved (review-24ba2ae4f9dbb2fd)                                                                   |
| T6   | delegated (writer trigger: 2+ non-trivial files) | 6085f90 (3-step builder)                       | RED: `order-draft` reducer (missing module), `ProductPicker`/`OrderSummaryStep` (missing modules), `NewOrderPage` flow 4 failing; GREEN: shared 62, api 79, web 55 (flow: search kiosco -> customer -> 2 products -> CURRENT_ACCOUNT -> cash toggle -> $40.000,00 preview -> POST with `priceMode: CASH` -> /orders/1); manual: API :3000 + Vite :5173, proxy `/api/customers?q=kiosco` 16, `/api/products` 71 (7 unpriced), `/api/payment-methods` 4, `/api/orders` []; no orders created (DB: 0 orders, nextOrderNumber 3261); install --frozen-lockfile, lint, typecheck, test, build, `prettier --check`: all pass | approved (review-24ba2ae4f9dbb2fd)                                                                   |
| —    | inline (one mechanical file)                     | 2fd2969                                        | `.atl/` ignored so the review preflight has no untracked files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | approved (same review as T1)                                                                         |

Reviewed boundary: 6085f90.

## Review follow-ups (non-blocking, from the T1+T2 review)

- [x] F1 `docker-compose.yml:8` default Postgres password does not match `.env.example` / `DATABASE_URL` (flagged by risk, readability, reliability and resilience lenses). Fixed: compose default password aligned with the root `.env.example` value supplied by the user (`.env*` files are not readable by the agent). `apps/api/.env.example` `DATABASE_URL` alignment done in c57098d.
- [x] F2 `apps/api/src/server.ts` ignores `listen` errors and does not validate `PORT`. Fixed with `parsePort` (`apps/api/src/config.ts`, TDD: RED missing module, GREEN 9 new tests) and Express 5 listen-callback error handling.
- [x] F3 `apps/web/vite.config.ts:9` dev proxy config flagged as unmatched with the API (verify when T5 adds routes). Resolved in b250d11: the API serves its routes at the root on port 3000, so the proxy forwards `/api/*` to `http://localhost:3000` and strips the `/api` prefix (`rewrite`); the web app will call `/api/...`.
- [ ] F4 Pricing overflow guards are untested; `DEFAULT_CASH_SURCHARGE_BPS` naming; dead test include in `packages/shared/tsconfig.json`.
- [ ] F5 Risk suggestions on `.github/workflows/ci.yml:8-14` and `pnpm-workspace.yaml:8-19` (release-age exclusions).
- [x] F6 `apps/api/prisma/schema.prisma:58` WARNING: `business_profile_singleton_check (id = 1)` vs autoincrement id — T4 seed must insert id 1 explicitly (or drop the check). Fixed: the seed upserts the profile with `id: 1`.
- [ ] F7 Suggestions: prove CHECK constraints beyond quantity, test the listen-error path, `prisma.config.ts` empty-URL fallback.
- [ ] F8 Seed WARNINGs (T4 review): empty `sortOrder` cells in CSV parsing (`parse.ts:167-170`); re-seed reactivates "Mayorista Diciembre 2026" and deactivates newer lists (`seed-database.ts:120-130`), which must be fixed before V2 monthly lists; price items for products removed from the CSV are never deleted (`seed-database.ts:132-157`). Suggestions: mid-field quote parsing, summary counts, customer-preservation test.
- [ ] F9 Data to confirm with the user: PIZZA INTEGRAL wholesale $9.500 > retail $9.100 (transcribed as printed); customer FRANCISCO WAISBLATT in MARGARITA BELEN (no locality seeded); three unusual phone numbers kept as-is.
- [ ] F10 Suggestions (T5 review): test client HTTP error mapping (`error-handler.ts:26-32`); order list sorts by `issuedAt` then `number`, consider `number` alone (`prisma-order-repository.ts:63-70`).
- [ ] F11 WARNING (T6 review): retrying "Confirmar pedido" after a network failure is not idempotent and can create a duplicate order with a new receipt number (`NewOrderPage.tsx:66-78`); add an idempotency key on `POST /orders`. Suggestions: test invalid order id in `OrderDetailPage`, test `use-api-query`.

## Open assumptions

- Local Postgres runs on host port 5435 (`POSTGRES_PORT`, bound to 127.0.0.1) so it coexists with the `mantenimiento-equipos` container on 5432.

- Postal codes per locality are seeded as known values and corrected in V2: only Resistencia (RCIA) has one (`3503`, from receipt 3260); Barranqueras and Puerto Vilelas stay null. Re-seeding never overwrites a postal code with null.
- Customers: 109 rows converted from `Clientes.xlsx` (no blank or exact duplicate rows). Same-name customers with different addresses (KIOSCO ONE x12, WALTER GRANDOTTI, MIGUEL RAMIREZ E HIJO SRL, WALTER VELAZQUE, LIBRADA LEDESMA) are distinct branches keyed by name + address. FRANCISCO WAISBLATT has city `MARGARITA BELEN` (unknown code): seeded without locality. Stray numbers (48, 18, 28) in an unnamed column of rows 27-29 were ignored. Suspicious phones kept as-is: `36245831065` (11 digits), `36246919` (8 digits), `1123275216` (Buenos Aires area). Re-seeding never updates existing customers.
- Price list: 71 products, 7 without wholesale price (unit items listed as `$ -`). PIZZA INTEGRAL has wholesale 9500 above retail 9100, transcribed as printed (likely a source error; confirm with the user). Article codes only known for the 17 products of receipt 3260; the rest have no code and are keyed by name.
- `@pedidos/shared` runtime export points to `dist` (`pnpm build` builds it first, topological order); its custom `source` export condition points to `src/index.ts` and is used by `tsx --conditions=source` in `pnpm dev`; both API Vitest configs alias it to `src/index.ts`, so no flow needs a manual pre-build (README "Using `@pedidos/shared` at runtime").
- Order numbers: `business_profile.nextOrderNumber` is incremented with one atomic `UPDATE ... RETURNING` inside the order transaction (row lock serializes concurrent creations; rollback returns the number). Order creation rejects (422) unknown customers too, not only archived ones; `GET /products` answers 422 `NO_ACTIVE_PRICE_LIST` when no list is active.
- Logo file pending from the user; text header fallback.

## Next step

T7 Receipt PDF with `@react-pdf/renderer`: replace the disabled "Descargar PDF" placeholder in `apps/web/src/features/orders/components/OrderDetail.tsx`. T6 review pending (candidate: 25b789e..T6 commit on `feat/wholesale-orders-v1-07-web`).
