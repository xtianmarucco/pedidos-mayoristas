import { fileURLToPath } from "node:url";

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
  resolve: {
    alias: {
      // `@pedidos/shared` exports its built `dist` at runtime; tests use the TypeScript sources so
      // they never depend on a prior `pnpm build`.
      "@pedidos/shared": fileURLToPath(
        new URL("../../packages/shared/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    include: ["src/**/*.int.test.ts", "prisma/seed/**/*.int.test.ts"],
    environment: "node",
    // One shared database: run files one at a time.
    fileParallelism: false,
  },
});
