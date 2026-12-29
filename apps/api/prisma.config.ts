import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Prisma 7 does not load `.env` files. Load `apps/api/.env` when present; a missing file is fine
// and variables already set in the environment (e.g. inline `DATABASE_URL=...`) win.
config({ quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // Run by `prisma db seed` (`pnpm db:seed`); idempotent, see `prisma/seed/seed-database.ts`.
    seed: "tsx prisma/seed/seed.ts",
  },
  datasource: {
    // Optional for `prisma generate` (no database needed); required by migrate and studio.
    url: process.env["DATABASE_URL"] ?? "",
  },
});
