/**
 * Seed entry point, run by `prisma db seed` (`pnpm db:seed`) through `tsx`. Idempotent: safe to
 * run again at any time. Needs `DATABASE_URL` (shell or `apps/api/.env`).
 */
import { config } from "dotenv";

import { createPrismaClient } from "../../src/db/client.js";
import { loadSeedData, seedDatabase } from "./seed-database.js";

config({ quiet: true });

const databaseUrl = process.env["DATABASE_URL"];
if (!databaseUrl) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const prisma = createPrismaClient(databaseUrl);
try {
  const data = await loadSeedData();
  for (const { name, code } of data.unknownLocalityCodes) {
    console.warn(`Unknown locality code "${code}" for customer "${name}": seeded without locality`);
  }
  const summary = await seedDatabase(prisma, data);
  console.log(
    `Seed done: ${summary.customersCreated} customers created ` +
      `(${summary.customersExisting} already present), ${summary.products} products, ` +
      `${summary.priceListItems} price list items.`,
  );
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
