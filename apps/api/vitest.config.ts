import { fileURLToPath } from "node:url";

import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // `@pedidos/shared` exports its built `dist` at runtime; tests use the TypeScript sources so
      // they never depend on a prior `pnpm build` (same alias as `vitest.int.config.ts`).
      "@pedidos/shared": fileURLToPath(
        new URL("../../packages/shared/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    include: ["src/**/*.test.ts", "prisma/seed/**/*.test.ts"],
    // Integration tests need PostgreSQL and run through `vitest.int.config.ts` (`test:int`).
    exclude: [...configDefaults.exclude, "**/*.int.test.ts"],
    environment: "node",
  },
});
