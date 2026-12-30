import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "../generated/prisma/client.js";
import { createPrismaClient } from "./client.js";

const databaseUrl = process.env["DATABASE_URL"];

/**
 * Database-level invariants of the users/sessions migration. Fixture users use an email with a
 * per-run suffix and are removed in `afterAll` (sessions cascade), so the suite can run against a
 * development database.
 */
describe.skipIf(!databaseUrl)("users and sessions schema constraints", () => {
  const suffix = randomUUID();
  const email = (name: string) => `${name}-${suffix}@test.invalid`;

  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createPrismaClient(databaseUrl ?? "");
  });

  // Filters by the per-run suffix, never by fixture ids (an undefined id would match every row).
  afterAll(async () => {
    if (!prisma) return;
    try {
      await prisma.user.deleteMany({ where: { email: { contains: suffix } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  function createUser(userEmail: string) {
    return prisma.user.create({
      data: { email: userEmail, name: "Test seller", passwordHash: "x", role: "SELLER" },
    });
  }

  it("creates an active user that must change its password", async () => {
    const user = await createUser(email("defaults"));

    expect(user).toMatchObject({ role: "SELLER", mustChangePassword: true, deactivatedAt: null });
  });

  it("rejects a duplicate email", async () => {
    await createUser(email("duplicate"));

    await expect(createUser(email("duplicate"))).rejects.toMatchObject({ code: "P2002" });
  });

  it("rejects an email that is not stored lowercased, so uniqueness ignores case", async () => {
    await expect(createUser(email("Mixed-Case"))).rejects.toThrow(/users_email_lowercase_check/);
  });

  it("stores sessions by token hash and deletes them with their user", async () => {
    const user = await createUser(email("sessions"));
    const tokenHash = `hash-${suffix}`;
    await prisma.session.create({
      data: { tokenHash, userId: user.id, expiresAt: new Date(Date.now() + 60_000) },
    });

    await expect(
      prisma.session.create({
        data: { tokenHash, userId: user.id, expiresAt: new Date(Date.now() + 60_000) },
      }),
    ).rejects.toMatchObject({ code: "P2002" });

    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.session.count({ where: { tokenHash } })).toBe(0);
  });
});
