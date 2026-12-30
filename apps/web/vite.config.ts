import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // `@pedidos/shared` exports its built `dist` by default. The web app bundles its TypeScript
      // sources instead (dev server, `vite build` and Vitest), so it never needs a prior shared
      // build and edits there hot-reload (same alias as the API's Vitest configs).
      "@pedidos/shared": fileURLToPath(
        new URL("../../packages/shared/src/index.ts", import.meta.url),
      ),
    },
  },
  server: {
    // The API serves its routes at the root (`/customers`, `/orders`, ...) on port 3000 (its
    // default `PORT`). The web app calls `/api/...` so dev requests reach the API through this
    // proxy with the `/api` prefix stripped; a production reverse proxy must do the same.
    // Same-origin requests carry the httpOnly session cookie and `Sec-Fetch-Site: same-origin`.
    // The original `Host` is kept (like nginx's `proxy_set_header Host $host`) so the API's
    // cross-site check, which falls back to comparing `Origin` with `Host`, also passes.
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: false,
        rewrite: (path) => path.replace(/^\/api(?=\/|$)/, ""),
      },
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/test/setup.ts"],
  },
});
