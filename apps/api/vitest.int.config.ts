import { config } from "dotenv";
import { defineConfig } from "vitest/config";

// Load `apps/api/.env` when present; inline `DATABASE_URL=...` wins. Without `DATABASE_URL` the
// integration suites are skipped.
config({ quiet: true });

/**
 * Integration tests (`*.int.test.ts`) against a real PostgreSQL database with the migrations
 * applied. Run with `pnpm --filter @pedidos/api test:int`.
 */
export default defineConfig({
  test: {
    include: ["src/**/*.int.test.ts"],
    environment: "node",
    // One shared database: run files one at a time.
    fileParallelism: false,
  },
});
