import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "prisma/seed/**/*.test.ts"],
    // Integration tests need PostgreSQL and run through `vitest.int.config.ts` (`test:int`).
    exclude: [...configDefaults.exclude, "**/*.int.test.ts"],
    environment: "node",
  },
});
