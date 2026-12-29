import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client.js";

/**
 * Creates a Prisma client backed by the `pg` driver adapter.
 *
 * No connection is opened until the first query, so creating a client needs no running database.
 * Callers own the client and must `$disconnect()` it.
 */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: databaseUrl });
  return new PrismaClient({ adapter });
}
