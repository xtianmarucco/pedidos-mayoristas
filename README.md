# Pedidos mayoristas

Wholesale order app for an ice-cream shop: pick a customer, pick products, save the order and download a PDF receipt.

## Stack

pnpm monorepo:

- `apps/api` — Express 5 API (TypeScript, ESM). Prisma + PostgreSQL arrive later.
- `apps/web` — React 19 + Vite + Tailwind 4 + React Router.
- `packages/shared` — zod schemas and pure domain logic (`@pedidos/shared`).

Money is always stored and computed as integer cents.

## Requirements

- Node.js 24+
- pnpm 11 (`corepack enable`)
- Docker (for PostgreSQL)

## Getting started

```bash
pnpm install
cp .env.example .env              # docker compose credentials
cp apps/api/.env.example apps/api/.env
pnpm docker:up                    # PostgreSQL 17 on localhost:5432
pnpm --filter @pedidos/api dev    # http://localhost:3000/health
pnpm --filter @pedidos/web dev    # http://localhost:5173
```

## Scripts

| Command            | What it does                       |
| ------------------ | ---------------------------------- |
| `pnpm test`        | Runs every workspace test (Vitest) |
| `pnpm lint`        | ESLint over the whole repository   |
| `pnpm typecheck`   | `tsc --noEmit` in every workspace  |
| `pnpm build`       | Builds every workspace             |
| `pnpm format`      | Formats with Prettier              |
| `pnpm docker:down` | Stops the database container       |
