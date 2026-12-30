import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import { SESSION_COOKIE_NAME } from "../../auth/infrastructure/session-cookie.js";
import { createTestDependencies, FakePasswordHasher } from "../../test-support/in-memory.js";

const hasher = new FakePasswordHasher();

async function setup() {
  const deps = createTestDependencies();
  const admin = await deps.auth.addUser({
    email: "admin@example.com",
    name: "Admin",
    role: "ADMIN",
    passwordHash: await hasher.hash("admin-password"),
    mustChangePassword: false,
  });
  const seller = await deps.auth.addUser({
    email: "ana@example.com",
    name: "Ana",
    role: "SELLER",
    passwordHash: await hasher.hash("seller-password"),
    mustChangePassword: false,
  });
  const app = createApp(deps);
  return { app, deps, admin, seller };
}

type App = Awaited<ReturnType<typeof setup>>["app"];

async function cookieFor(app: App, email: string, password: string): Promise<string> {
  const response = await request(app).post("/auth/login").send({ email, password });
  expect(response.status).toBe(200);
  return String(response.headers["set-cookie"]).split(";")[0]!;
}

const asAdmin = (app: App) => cookieFor(app, "admin@example.com", "admin-password");

/** Fails the seller's login until the throttle blocks it (5 failures per email). */
async function lockOutSeller(app: App, password = "wrong-password"): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await request(app).post("/auth/login").send({ email: "ana@example.com", password });
  }
  const blocked = await request(app)
    .post("/auth/login")
    .send({ email: "ana@example.com", password: "seller-password" });
  expect(blocked.status).toBe(429);
}

describe("users admin API access", () => {
  it("answers 401 without a session and 403 for a seller, whatever AUTH_REQUIRED says", async () => {
    const { app } = await setup();
    const sellerCookie = await cookieFor(app, "ana@example.com", "seller-password");

    expect((await request(app).get("/users")).status).toBe(401);
    const forbidden = await request(app).get("/users").set("Cookie", sellerCookie);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe("FORBIDDEN");
  });
});

describe("GET /users", () => {
  it("lists every account", async () => {
    const { app } = await setup();

    const response = await request(app)
      .get("/users")
      .set("Cookie", await asAdmin(app));

    expect(response.status).toBe(200);
    expect(response.body.users).toEqual([
      expect.objectContaining({ email: "admin@example.com", role: "ADMIN", active: true }),
      expect.objectContaining({ email: "ana@example.com", role: "SELLER", active: true }),
    ]);
    expect(response.body.users[0]).not.toHaveProperty("passwordHash");
  });
});

describe("POST /users", () => {
  it("creates a seller with a one-time temporary password that must be changed", async () => {
    const { app, deps } = await setup();

    const response = await request(app)
      .post("/users")
      .set("Cookie", await asAdmin(app))
      .send({ email: "Bea@Example.com", name: "Bea", role: "SELLER" });

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({
      email: "bea@example.com",
      name: "Bea",
      role: "SELLER",
      active: true,
      mustChangePassword: true,
    });
    const { temporaryPassword } = response.body as { temporaryPassword: string };
    expect(temporaryPassword).toMatch(/^[A-Za-z0-9]{12}$/);
    const stored = deps.auth.users.find(({ email }) => email === "bea@example.com");
    expect(stored?.passwordHash).toBe(await hasher.hash(temporaryPassword));

    const login = await request(app)
      .post("/auth/login")
      .send({ email: "bea@example.com", password: temporaryPassword });
    expect(login.body).toMatchObject({ mustChangePassword: true });
  });

  it("answers 409 for an email already in use", async () => {
    const { app } = await setup();

    const response = await request(app)
      .post("/users")
      .set("Cookie", await asAdmin(app))
      .send({ email: "ANA@example.com", name: "Other Ana", role: "SELLER" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_TAKEN");
  });
});

describe("PATCH /users/:id", () => {
  it("renames and promotes a user", async () => {
    const { app, seller } = await setup();

    const response = await request(app)
      .patch(`/users/${seller.id}`)
      .set("Cookie", await asAdmin(app))
      .send({ name: "Ana María", role: "ADMIN" });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: "Ana María", role: "ADMIN" });
  });

  it("deactivates a user and logs them out everywhere, then reactivates", async () => {
    const { app, seller } = await setup();
    const adminCookie = await asAdmin(app);
    const sellerCookie = await cookieFor(app, "ana@example.com", "seller-password");

    const deactivated = await request(app)
      .patch(`/users/${seller.id}`)
      .set("Cookie", adminCookie)
      .send({ active: false });

    expect(deactivated.status).toBe(200);
    expect(deactivated.body).toMatchObject({ active: false });
    expect((await request(app).get("/auth/me").set("Cookie", sellerCookie)).status).toBe(401);

    const reactivated = await request(app)
      .patch(`/users/${seller.id}`)
      .set("Cookie", adminCookie)
      .send({ active: true });
    expect(reactivated.body).toMatchObject({ active: true });
    expect(
      (
        await request(app)
          .post("/auth/login")
          .send({ email: "ana@example.com", password: "seller-password" })
      ).status,
    ).toBe(200);
  });

  it("unlocks a reactivated seller blocked by failed logins", async () => {
    const { app, seller } = await setup();
    const adminCookie = await asAdmin(app);
    await request(app)
      .patch(`/users/${seller.id}`)
      .set("Cookie", adminCookie)
      .send({ active: false });
    await lockOutSeller(app, "seller-password");

    await request(app)
      .patch(`/users/${seller.id}`)
      .set("Cookie", adminCookie)
      .send({ active: true });

    const login = await request(app)
      .post("/auth/login")
      .send({ email: "ana@example.com", password: "seller-password" });
    expect(login.status).toBe(200);
  });

  it("refuses to leave no active admin", async () => {
    const { app, admin } = await setup();
    const adminCookie = await asAdmin(app);

    for (const change of [{ active: false }, { role: "SELLER" }]) {
      const response = await request(app)
        .patch(`/users/${admin.id}`)
        .set("Cookie", adminCookie)
        .send(change);

      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe("LAST_ACTIVE_ADMIN");
    }
  });

  it("answers 404 for an unknown user", async () => {
    const { app } = await setup();

    const response = await request(app)
      .patch("/users/999")
      .set("Cookie", await asAdmin(app))
      .send({ name: "Nobody" });

    expect(response.status).toBe(404);
  });
});

describe("POST /users/:id/reset-password", () => {
  it("sets a new temporary password, forces a change and revokes the user's sessions", async () => {
    const { app, seller } = await setup();
    const sellerCookie = await cookieFor(app, "ana@example.com", "seller-password");

    const response = await request(app)
      .post(`/users/${seller.id}/reset-password`)
      .set("Cookie", await asAdmin(app));

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ id: seller.id, mustChangePassword: true });
    expect((await request(app).get("/auth/me").set("Cookie", sellerCookie)).status).toBe(401);
    const login = await request(app)
      .post("/auth/login")
      .send({ email: "ana@example.com", password: response.body.temporaryPassword });
    expect(login.status).toBe(200);
    expect(login.headers["set-cookie"]).toBeDefined();
    expect(String(login.headers["set-cookie"])).toContain(`${SESSION_COOKIE_NAME}=`);
  });

  it("unlocks a seller blocked by failed logins", async () => {
    const { app, seller } = await setup();
    const adminCookie = await asAdmin(app);
    await lockOutSeller(app);

    const response = await request(app)
      .post(`/users/${seller.id}/reset-password`)
      .set("Cookie", adminCookie);

    const login = await request(app)
      .post("/auth/login")
      .send({ email: "ana@example.com", password: response.body.temporaryPassword });
    expect(login.status).toBe(200);
  });
});
