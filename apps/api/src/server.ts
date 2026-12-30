import { createApp } from "./app.js";
import { createPrismaDependencies } from "./composition.js";
import { parseAuthRequired, parsePort, parseTrustProxy } from "./config.js";
import { createPrismaClient } from "./db/client.js";

const port = parsePort(process.env.PORT);
const authRequired = parseAuthRequired(process.env["AUTH_REQUIRED"]);
const trustProxy = parseTrustProxy(process.env["TRUST_PROXY"]);
// Production is served over HTTPS (Traefik), so the session cookie is `Secure` there.
const secureCookies = process.env["NODE_ENV"] === "production";
const databaseUrl = process.env["DATABASE_URL"];
if (!databaseUrl) {
  console.error("DATABASE_URL is not set (shell or apps/api/.env)");
  process.exit(1);
}

const prisma = createPrismaClient(databaseUrl);

// Express 5 invokes the listen callback with the error when binding fails (e.g. EADDRINUSE).
const app = createApp(createPrismaDependencies(prisma), {
  authRequired,
  secureCookies,
  trustProxy,
});
const server = app.listen(port, (error?: Error) => {
  if (error) {
    console.error(`API failed to listen on port ${port}:`, error);
    process.exit(1);
  }
  console.log(
    `API listening on http://localhost:${port} (sessions ${authRequired ? "required" : "optional"})`,
  );
});

function shutdown(): void {
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
