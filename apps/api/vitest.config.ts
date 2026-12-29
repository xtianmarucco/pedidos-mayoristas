import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Integration tests need PostgreSQL and run through `vitest.int.config.ts` (`test:int`).
    exclude: [...configDefaults.exclude, "src/**/*.int.test.ts"],
    environment: "node",
  },
});
