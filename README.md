# Pedidos mayoristas

Wholesale order app for an ice-cream shop: pick a customer, pick products, save the order and download a PDF receipt.

## Stack

pnpm monorepo:

- `apps/api` — Express 5 API (TypeScript, ESM) with Prisma 7 + PostgreSQL 17 (`pg` driver adapter).
- `apps/web` — React 19 + Vite + Tailwind 4 + React Router.
- `packages/shared` — zod schemas and pure domain logic (`@pedidos/shared`).

Money is always stored and computed as integer cents.

## Requirements

- Node.js 24+
- pnpm 11 (`corepack enable`)
- Docker (for PostgreSQL)

## Getting started

```bash
pnpm install                      # also generates the Prisma client (postinstall)
cp .env.example .env              # docker compose credentials
cp apps/api/.env.example apps/api/.env   # DATABASE_URL for the API and Prisma CLI
pnpm docker:up                    # PostgreSQL 17 on localhost:5435
pnpm db:migrate                   # applies the Prisma migrations
pnpm db:seed                      # loads customers, products and the price list (idempotent)
pnpm --filter @pedidos/api dev    # http://localhost:3000/health
pnpm --filter @pedidos/web dev    # http://localhost:5173
```

Every API route except `/health` and `/auth/login` requires a session, so create a local admin
before logging in. From `apps/api`, with `DATABASE_URL` set in the shell:

```bash
pnpm exec tsx --conditions=source src/users/cli/create-admin.ts
```

(`pnpm create-admin:dev` from `apps/api` runs the same command with `apps/api/.env` loaded.) It asks for email, name and password (at least 10 characters, not echoed). Sellers are then
managed from the "Vendedores" page of the web app.

## Scripts

| Command            | What it does                                                   |
| ------------------ | -------------------------------------------------------------- |
| `pnpm test`        | Runs every workspace unit test (Vitest)                        |
| `pnpm lint`        | ESLint over the whole repository                               |
| `pnpm typecheck`   | `tsc --noEmit` in every workspace                              |
| `pnpm build`       | Builds every workspace                                         |
| `pnpm format`      | Formats with Prettier                                          |
| `pnpm docker:down` | Stops the database container                                   |
| `pnpm db:migrate`  | `prisma migrate dev`: applies migrations, creates new ones     |
| `pnpm db:generate` | `prisma generate`: regenerates the client (no database needed) |
| `pnpm db:studio`   | Opens Prisma Studio                                            |
| `pnpm db:seed`     | `prisma db seed`: loads the seed data (safe to re-run)         |

## Database

- Schema: `apps/api/prisma/schema.prisma`; migrations: `apps/api/prisma/migrations`.
- Prisma 7 does not load `.env` files by itself: `apps/api/prisma.config.ts` loads `apps/api/.env`
  when it exists, and a `DATABASE_URL` set in the shell always wins.
- The generated client lives in `apps/api/src/generated/prisma` (gitignored); `pnpm install` and
  `pnpm db:generate` rebuild it. Use it through `createPrismaClient` in `apps/api/src/db/client.ts`.
- CHECK constraints (positive quantities, non-negative cents) are hand-written in the migration
  SQL because Prisma cannot express them; the schema header lists their names.
- To create a migration: edit the schema, run `pnpm db:migrate --name <change>`, then
  `pnpm db:generate` (Prisma 7 `migrate dev` does not regenerate the client).

### Seed data

`pnpm db:seed` runs `apps/api/prisma/seed/seed.ts` (configured in `prisma.config.ts`). It loads:

- `prisma/seed/data/customers.csv`: customers converted from the `Clientes.xlsx` spreadsheet
  (`name,address,phone,localityCode`). Unknown locality codes are seeded without a locality.
- `prisma/seed/data/price-list-2026-12.csv`: the "Mayorista Diciembre 2026" price list
  transcribed from the PDF (prices in whole pesos; an empty price means "$ -", no price).
- Localities, product categories, payment methods and the business profile (id 1) from
  `prisma/seed/reference-data.ts`.

The seed is idempotent: rows are matched by natural keys, the seeded price list becomes the only
active one, existing customers are left untouched (except backfilling a missing locality) and the business profile never resets its
`nextOrderNumber`.

Integration tests (`*.int.test.ts`) run against the database and are skipped without
`DATABASE_URL`:

```bash
pnpm --filter @pedidos/api test:int
```

## API

Routes are served at the root of the API (`http://localhost:3000`); in development the web app
calls `/api/...` and the Vite dev server proxies it to the API with the `/api` prefix stripped
(`apps/web/vite.config.ts`).

| Route                        | Description                                                                |
| ---------------------------- | -------------------------------------------------------------------------- |
| `GET /health`                | Liveness check                                                             |
| `GET /customers?q=`          | Non-archived customers matching `q` (name or address), max 50              |
| `GET /products`              | Non-archived products with the active price list prices                    |
| `GET /payment-methods`       | Payment methods with their default price mode                              |
| `GET /business-profile`      | Business name, address and logo URL printed on the receipt header          |
| `POST /orders`               | Creates an order priced on the server (see below); 201 with the full order |
| `GET /orders?limit=&offset=` | Order summaries, newest first (`limit` 1..200, default 50)                 |
| `GET /orders/:id`            | Full order with its lines and payment method                               |

`POST /orders` takes `customerId`, `paymentMethodId`, optional `priceMode` (`LIST` | `CASH`;
when omitted the payment method's default applies, so `CASH` on a current-account order is the
manual exception), optional `observation` and `items: [{ productId, quantity }]` (no repeated
products). In one transaction it validates the customer, payment method and products against the
active price list, prices the lines with `orderTotal` from `@pedidos/shared` (business profile
cash surcharge), takes the next number from `business_profile.nextOrderNumber` with an atomic
`UPDATE ... RETURNING` (the row lock serializes concurrent orders; a rejected order keeps its
number) and stores customer and product snapshots.

`POST /orders` is idempotent and requires an `Idempotency-Key` header (a UUID; 400
`IDEMPOTENCY_KEY_REQUIRED` / `IDEMPOTENCY_KEY_INVALID` otherwise, since the web app is its only
client). The key and a SHA-256 of the canonical request (field order irrelevant; item order and
the trimmed observation count) are stored on the order (`orders.idempotencyKey` is unique):

- new key: the order is created, 201;
- same key and same request (a retry): nothing is created and no number is taken; 200 with the
  stored order and `Idempotent-Replayed: true`;
- same key with a different request: 422 `IDEMPOTENCY_KEY_REUSED`, nothing is created.

The key is looked up before any work; concurrent requests with the same key are settled by the
unique index: the losing transaction fails on insert and rolls back (returning its reserved
number), then the request answers with the winner (200) or 422 if its request differs.

Errors always use `{ "error": { "code", "message", "details"? } }`: 400 for invalid input
(`VALIDATION_ERROR`, `INVALID_JSON`), 404 for unknown resources, 422 for business rule
violations and 500 (`INTERNAL_ERROR`, no internals) for anything else. Request and response
schemas live in `packages/shared` (zod) so the web app can reuse them.

Each feature (`business-profile`, `customers`, `products`, `payment-methods`, `orders`) follows
a hexagonal layout: `domain` (types and rules), `application` (use cases and the ports they need)
and `infrastructure` (Prisma repositories and Express routers). `src/composition.ts` wires the Prisma
adapters; `createApp(deps)` takes the ports so tests can pass in-memory fakes.

`pnpm --filter @pedidos/api dev` and `start` load `apps/api/.env` when it exists
(`--env-file-if-exists`); variables set in the shell win.

### Using `@pedidos/shared` at runtime

`@pedidos/shared` exports TypeScript sources for type checking (`types`) and its compiled
`dist` for Node (`default`). Nothing needs a manual pre-build:

- `pnpm build` runs workspaces in dependency order, so `packages/shared` is built before the API
  and `pnpm --filter @pedidos/api start` runs against the fresh `dist`. To build only the API,
  use `pnpm --filter @pedidos/api... build` (the trailing `...` builds its dependencies first).
- `pnpm --filter @pedidos/api dev` runs `tsx` with `--conditions=source`, which selects the
  package's custom `source` export (its `src/index.ts`), so edits in `packages/shared` reload
  without building.
- Vitest (`test`, `test:int`) aliases `@pedidos/shared` to its sources in the API's Vitest
  configs.
- The web app aliases `@pedidos/shared` to its sources in `apps/web/vite.config.ts`, so the dev
  server, `vite build` and the web Vitest suite all bundle the TypeScript sources directly.

## Web

`pnpm --filter @pedidos/web dev` serves the app on `http://localhost:5173` (start the API too).
UI copy is in Spanish; code is in English.

| Route         | Screen                                                             |
| ------------- | ------------------------------------------------------------------ |
| `/`           | Redirects to `/orders/new`                                         |
| `/orders/new` | Order builder in three steps: Cliente → Productos → Resumen        |
| `/orders`     | Orders, newest first, with a receipt PDF download per row          |
| `/orders/:id` | Order detail (customer snapshot, lines, total) and "Descargar PDF" |

Layout (`apps/web/src`): `features/{orders,customers,products,payment-methods,business-profile}`
hold each feature's API calls, presentational components and containers (pages own data fetching and
state; components are pure props → UI); `shared/{api,ui,format,hooks}` hold the typed API client,
atomic UI pieces and formatters; `app/` holds the shell.

- **API client** (`shared/api/client.ts`): `fetch` against `/api`, validates every response with
  the shared zod schemas and turns the `{ error }` envelope into an `ApiError` (`status`, `code`,
  `message`, `details`); `describeApiError` maps codes to Spanish messages. Server state uses a
  small `useApiQuery` hook (abortable, keyed reloads) instead of a query library: the app has
  four read queries and one mutation, with no shared cache to invalidate.
- **Price mode in the builder** (`features/orders/model/order-draft.ts`): the "Aplicar precio
  contado" checkbox follows the selected payment method's default price mode (`CASH` ⇒
  checked). Toggling it stores a manual override only when it differs from that default; the
  override persists until a different payment method is selected. `POST /orders` carries
  `priceMode` only for that manual exception, so the server applies the method default
  otherwise.
- **Safe retries** (`features/orders/model/submission-attempt.ts`): "Confirmar pedido" sends an
  `Idempotency-Key` (v4 UUID, with a `getRandomValues` fallback for plain-http LAN access). The
  key is bound to the exact request body: confirming the same body again (after any failure that
  may have saved the order, shown as "No pudimos confirmar si el pedido se guardó. Reintentá: no
  se va a duplicar.") reuses it, so the API replays the saved order instead of numbering a new one; any
  change to customer, items, payment method, price mode or observation gets a new key, and so
  does the next confirmation after a 422 `IDEMPOTENCY_KEY_REUSED`. 201 and 200 both open the
  order detail. Only a 4xx carrying the API error envelope (400 validation, 404, 422 business
  rules) proves nothing was saved and shows its specific message; network errors, every 5xx,
  non-envelope HTTP errors from proxies or gateways, a 2xx whose body fails validation, aborts,
  timeouts and unexpected errors are "maybe saved" (table in `isUnknownOutcome`).
- **Totals** shown before confirming are a preview computed with `orderTotal` from
  `@pedidos/shared` (10% surcharge); the API prices the order again and is the source of truth.
- Money is formatted like the paper receipt (`$432.900,00`, `shared/format/money.ts`).
- **Receipt PDF** (`features/orders/receipt`): `ReceiptDocument` is a pure
  `@react-pdf/renderer` document reproducing paper receipt No. 3260 (A4), fed by
  `toReceiptViewModel`, which only reads the order's issue-time snapshots, dates the receipt in
  Argentina time (`America/Argentina/Buenos_Aires`) and prints the unit prices actually charged.
  `downloadReceipt` loads the renderer with a dynamic `import()` on the first click, so the
  ~1.3 MB PDF chunk stays out of the main bundle, and saves `recibo-<number>.pdf`. The bundled
  logo (`receipt/assets/grido-logo.png`) falls back to a text header when it cannot be fetched.
  Long orders continue on further pages with the column headers repeated; TOTAL closes the last
  page. The business profile is fetched once per session. To preview the layout:
  `RECEIPT_PREVIEW_PATH=/abs/path/receipt.pdf pnpm --filter @pedidos/web exec vitest run ReceiptDocument`.

## Deploy on Dokploy

Production runs as one Docker Compose application built on the server from this private
repository (`docker-compose.prod.yml`): `db` (Postgres 17, named volume `pgdata`), `api` (applies
pending migrations on every start, then serves on port 3000) and `web` (nginx on port 8080: the SPA
plus `/api/*` proxied to the API with the prefix stripped). Only `web` gets a domain; nothing is
published on host ports. Never push these images to a registry: the seed data holds customer
details.

Access is the app's own login: every API route except `/health` and `/auth/login` requires a
session (an `httpOnly`, `SameSite=Lax` cookie, `Secure` because the API runs with
`NODE_ENV=production`). There is no site-wide password in nginx.

1. **Prerequisites.** A Dokploy server with this GitHub repository connected through Dokploy's
   GitHub integration (the repository stays private) and a DNS record for the chosen domain
   pointing at the server.
2. **Create the application.** In a Dokploy project: _Create Service → Compose_, type _Docker
   Compose_, provider _GitHub_, this repository, branch `main`, compose path
   `./docker-compose.prod.yml`.
3. **Environment.** In the _Environment_ tab paste the variables of `.env.prod.example` with real
   values. Use a long random `POSTGRES_PASSWORD` made of letters and digits only (it is embedded
   in the database URL). Required: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`. Optional:
   `TRUST_PROXY`, the reverse proxies in front of the API trusted for `X-Forwarded-For` (default
   `2`: Traefik → nginx → API; the login rate limit keys on the client IP it yields). Dokploy
   writes the variables to the `.env` the compose file reads.
4. **Domain.** _Domains → Add domain_: service `web`, container port `8080`, path `/`, your host,
   HTTPS on (Let's Encrypt). Dokploy adds the Traefik labels and attaches `web` to
   `dokploy-network`; the compose file does not declare that network itself.
5. **Deploy.** Press _Deploy_ and wait until `db`, `api` and `web` are healthy. The `api` logs show
   `All migrations have been successfully applied.` (or `No pending migrations to apply.`).
6. **First admin (once).** Open a terminal on the running `api` container from Dokploy (its
   container terminal, shell `sh`) and run:

   ```sh
   cd /app/apps/api
   npm run create-admin
   ```

   It asks for email, name and password (at least 10 characters, not echoed). Log in with that
   account; sellers are then created and managed from the "Vendedores" page (an admin sets a
   temporary password and the seller must change it on first login).

7. **First seed (once).** In the same `api` container terminal run (from `/app/apps/api`):

   ```sh
   cd /app/apps/api
   prisma db seed
   ```

   It loads 109 customers, 71 products and the December 2026 price list and prints
   `Seed done: ...`. From a shell on the server the equivalent is
   `docker compose -p <app-name> -f docker-compose.prod.yml --profile seed run --rm seed`, run in
   the application's code directory, where `<app-name>` is the compose project name Dokploy shows
   for the application.

8. **Verify.** `https://<domain>/api/health` returns `{"status":"ok"}`, `https://<domain>/` opens
   the login page, and any other API route without a session (for example
   `https://<domain>/api/orders`) answers `401`.
9. **Updates.** Merge to `main` and press _Deploy_ (or enable auto deploy). Images are rebuilt and
   pending migrations run automatically when `api` starts; data stays in the `pgdata` volume.
10. **Backups.** All data lives in the `pgdata` named volume. Dokploy's _Volume Backups_ can copy
    it to an S3 destination on a schedule (enable "Stop service during backup" for a consistent
    copy). For logical backups, run `pg_dump` from the `db` container terminal, for example
    `pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > /tmp/pedidos.dump`, and copy the file
    off the server.

**Migrating from basic auth.** Deployments made before the login existed protected the whole
site with nginx basic auth. When deploying this version, keep `BASIC_AUTH_USER` and
`BASIC_AUTH_PASSWORD` in the application's _Environment_ tab for now: this version ignores them,
but the previous `docker-compose.prod.yml` requires them, so a rollback would fail to start without
them. Deploy, create the first admin (step 6) right away (until then nobody can log in), and verify
(step 8). Only once the release is confirmed, remove both variables from Dokploy.

> **Warning:** the seed is idempotent but not neutral: re-running it makes the December 2026 price
> list the only active one again (follow-up F8). Run it only for the first load unless that is what
> you want.

**Local smoke test** of the production stack (distinct project name, web published on
`127.0.0.1:8088` through an override file, throwaway credentials in an env file outside the repo):

```bash
# smoke.override.yml: services: { web: { ports: ["127.0.0.1:8088:8080"] } }
docker compose -p pedidos-prod-smoke -f docker-compose.prod.yml -f smoke.override.yml \
  --env-file smoke.env up -d --build --wait
docker compose -p pedidos-prod-smoke -f docker-compose.prod.yml -f smoke.override.yml \
  --env-file smoke.env exec api prisma db seed
curl http://127.0.0.1:8088/api/health        # {"status":"ok"}
curl -i http://127.0.0.1:8088/api/orders     # 401 without a session
docker compose -p pedidos-prod-smoke -f docker-compose.prod.yml -f smoke.override.yml \
  --env-file smoke.env --profile seed down -v --rmi local
```
