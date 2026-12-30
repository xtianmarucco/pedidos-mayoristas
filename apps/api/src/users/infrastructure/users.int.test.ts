import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPrismaClient } from "../../db/client.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { DuplicateEmailError } from "../domain/user-account.js";
import { PrismaUserRepository } from "./prisma-user-repository.js";
import { UpdateUser } from "../application/manage-users.js";

const databaseUrl = process.env["DATABASE_URL"];

const noLockouts = { unlockEmail: () => undefined };

/**
 * Users admin repository against PostgreSQL. Fixture users carry a per-run suffix in their email
 * and are deleted in `afterAll` (sessions cascade); other accounts are only read.
 */
describe.skipIf(!databaseUrl)("users repository (database)", () => {
  const suffix = randomUUID();
  const email = (name: string) => `${name}-${suffix}@test.invalid`;

  let prisma: PrismaClient;
  let users: PrismaUserRepository;

  beforeAll(() => {
    prisma = createPrismaClient(databaseUrl ?? "");
    users = new PrismaUserRepository(prisma);
  });

  afterAll(async () => {
    if (!prisma) return;
    try {
      await prisma.user.deleteMany({ where: { email: { contains: suffix } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const newAccount = (name: string, role: "ADMIN" | "SELLER" = "SELLER") => ({
    email: email(name),
    name,
    role,
    passwordHash: "x",
    mustChangePassword: true,
  });

  it("creates an account and reports a taken email as DuplicateEmailError", async () => {
    const created = await users.create(newAccount("seller"));

    expect(created).toMatchObject({
      email: email("seller"),
      active: true,
      mustChangePassword: true,
    });
    await expect(users.create(newAccount("seller"))).rejects.toBeInstanceOf(DuplicateEmailError);
  });

  it("locks the active admins inside a transaction", async () => {
    const admin = await users.create(newAccount("admin", "ADMIN"));

    const ids = await users.transaction((store) => store.lockActiveAdminIds());

    expect(ids).toContain(admin.id);
  });

  it("deactivates an account and revokes its sessions", async () => {
    const seller = await users.create(newAccount("deactivated"));
    await prisma.session.create({
      data: {
        tokenHash: `hash-${suffix}`,
        userId: seller.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    const updated = await new UpdateUser(users, noLockouts).execute(seller.id, { active: false });

    expect(updated.active).toBe(false);
    expect(await prisma.session.count({ where: { userId: seller.id } })).toBe(0);
    expect(
      (await new UpdateUser(users, noLockouts).execute(seller.id, { active: true })).active,
    ).toBe(true);
  });
});
