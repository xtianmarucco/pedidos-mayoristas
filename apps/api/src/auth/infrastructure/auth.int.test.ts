import { randomUUID } from "node:crypto";

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import { createPrismaDependencies } from "../../composition.js";
import { createPrismaClient } from "../../db/client.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { hashSessionToken } from "../application/session-tokens.js";
import { Argon2PasswordHasher } from "./argon2-password-hasher.js";
import { PrismaAuthRepository } from "./prisma-auth-repository.js";
import { SESSION_COOKIE_NAME } from "./session-cookie.js";

const databaseUrl = process.env["DATABASE_URL"];

/**
 * Login, session and password change against PostgreSQL with the real argon2id hasher. Fixture
 * users carry a per-run suffix in their email and are deleted in `afterAll` (sessions cascade).
 */
describe.skipIf(!databaseUrl)("auth (database)", () => {
  const suffix = randomUUID();
  const email = `seller-${suffix}@test.invalid`;
  const password = "temporary-password";

  let prisma: PrismaClient;
  let app: ReturnType<typeof createApp>;
  let userId: number;

  beforeAll(async () => {
    prisma = createPrismaClient(databaseUrl ?? "");
    app = createApp(createPrismaDependencies(prisma), { authRequired: true });
    userId = (
      await prisma.user.create({
        data: {
          email,
          name: "Test seller",
          role: "SELLER",
          passwordHash: await new Argon2PasswordHasher().hash(password),
        },
      })
    ).id;
  });

  afterAll(async () => {
    if (!prisma) return;
    try {
      await prisma.user.deleteMany({ where: { email: { contains: suffix } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  function tokenFrom(response: request.Response): string {
    const cookie = String(response.headers["set-cookie"]);
    const token = new RegExp(`^${SESSION_COOKIE_NAME}=([^;]+)`).exec(cookie)?.[1];
    if (!token) throw new Error("No session cookie");
    return token;
  }

  it("logs in (any email case), forces the password change, then opens the app", async () => {
    const login = await request(app)
      .post("/auth/login")
      .send({ email: email.toUpperCase(), password });
    expect(login.status).toBe(200);
    expect(login.body).toMatchObject({ id: userId, mustChangePassword: true });
    const token = tokenFrom(login);
    const cookie = `${SESSION_COOKIE_NAME}=${token}`;
    expect(
      await prisma.session.count({ where: { userId, tokenHash: hashSessionToken(token) } }),
    ).toBe(1);

    expect((await request(app).get("/payment-methods").set("Cookie", cookie)).status).toBe(403);
    const changed = await request(app)
      .post("/auth/change-password")
      .set("Cookie", cookie)
      .send({ currentPassword: password, newPassword: "a-permanent-password" });
    expect(changed.status).toBe(200);
    expect((await request(app).get("/payment-methods").set("Cookie", cookie)).status).toBe(200);

    expect((await request(app).post("/auth/logout").set("Cookie", cookie)).status).toBe(204);
    expect(await prisma.session.count({ where: { userId } })).toBe(0);
    expect((await request(app).get("/auth/me").set("Cookie", cookie)).status).toBe(401);
  });

  it("rejects a deactivated user's open session immediately", async () => {
    const login = await request(app)
      .post("/auth/login")
      .send({ email, password: "a-permanent-password" });
    const cookie = `${SESSION_COOKIE_NAME}=${tokenFrom(login)}`;
    await prisma.user.update({ where: { id: userId }, data: { deactivatedAt: new Date() } });

    expect((await request(app).get("/auth/me").set("Cookie", cookie)).status).toBe(401);
    expect(
      (await request(app).post("/auth/login").send({ email, password: "a-permanent-password" }))
        .status,
    ).toBe(401);
  });

  it("changes the password and revokes every other session of the user in one go", async () => {
    const other = await prisma.user.create({
      data: {
        email: `other-${suffix}@test.invalid`,
        name: "Other seller",
        role: "SELLER",
        passwordHash: "old-hash",
        mustChangePassword: true,
      },
    });
    const expiresAt = new Date(Date.now() + 60_000);
    await prisma.session.createMany({
      data: ["keep", "other-device", "another-device"].map((name) => ({
        tokenHash: `${name}-${suffix}`,
        userId: other.id,
        expiresAt,
      })),
    });

    const updated = await new PrismaAuthRepository(prisma).changePassword(
      other.id,
      "new-hash",
      `keep-${suffix}`,
    );

    expect(updated).toMatchObject({ id: other.id, mustChangePassword: false });
    expect(await prisma.user.findUnique({ where: { id: other.id } })).toMatchObject({
      passwordHash: "new-hash",
      mustChangePassword: false,
    });
    const sessions = await prisma.session.findMany({ where: { userId: other.id } });
    expect(sessions.map(({ tokenHash }) => tokenHash)).toEqual([`keep-${suffix}`]);
  });
});
