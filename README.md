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
active one, existing customers are left untouched and the business profile never resets its
`nextOrderNumber`.

Integration tests (`*.int.test.ts`) run against the database and are skipped without
`DATABASE_URL`:

```bash
pnpm --filter @pedidos/api test:int
```
