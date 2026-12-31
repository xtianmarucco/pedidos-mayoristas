import request from "supertest";
import { describe, expect, it } from "vitest";

import { type AppOptions, createApp } from "../../app.js";
import { createTestDependencies, FakePasswordHasher } from "../../test-support/in-memory.js";
import { SESSION_LIFETIME_MS } from "../application/sessions.js";
import { SESSION_COOKIE_NAME } from "./session-cookie.js";

const PASSWORD = "correct-password";

async function setup(options: Partial<AppOptions> = {}, mustChangePassword = false) {
  const deps = createTestDependencies();
  const user = await deps.auth.addUser({
    email: "ana@example.com",
    name: "Ana",
    role: "SELLER",
    passwordHash: await new FakePasswordHasher().hash(PASSWORD),
    mustChangePassword,
  });
  const app = createApp(deps, options);
  return { app, deps, user };
}

type App = Awaited<ReturnType<typeof setup>>["app"];

function login(app: App, password = PASSWORD, email = "ana@example.com") {
  return request(app).post("/auth/login").send({ email, password });
}

/** Logs in and returns the `Cookie` header value carrying the session. */
async function sessionCookie(app: App): Promise<string> {
  const response = await login(app);
  expect(response.status).toBe(200);
  const setCookie = ([] as string[]).concat(response.headers["set-cookie"] ?? []);
  const cookie = setCookie.find((value) => value.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!cookie) throw new Error("No session cookie");
  return cookie.split(";")[0]!;
}

describe("POST /auth/login", () => {
  it("answers the user and sets an httpOnly, SameSite=Lax session cookie", async () => {
    const { app, user } = await setup();

    const response = await login(app);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: user.id,
      email: "ana@example.com",
      name: "Ana",
      role: "SELLER",
      mustChangePassword: false,
    });
    const cookie = String(response.headers["set-cookie"]);
    expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE_NAME}=[\\w-]{43};`));
    const expires = Date.parse(/; Expires=([^;]+)/.exec(cookie)?.[1] ?? "");
    expect(expires - Date.now()).toBeGreaterThan(SESSION_LIFETIME_MS - 60_000);
    expect(expires - Date.now()).toBeLessThanOrEqual(SESSION_LIFETIME_MS);
    expect(cookie).toMatch(/; Path=\//);
    expect(cookie).toMatch(/; HttpOnly/);
    expect(cookie).toMatch(/; SameSite=Lax/);
    expect(cookie).not.toMatch(/Secure/);
  });

  it("marks the cookie Secure when secure cookies are on (production)", async () => {
    const { app } = await setup({ secureCookies: true });

    const response = await login(app);

    expect(String(response.headers["set-cookie"])).toMatch(/; Secure/);
  });

  it("answers a generic 401 for a wrong password or an unknown email", async () => {
    const { app } = await setup();

    for (const response of [await login(app, "wrong"), await login(app, PASSWORD, "x@y.co")]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
      });
      expect(response.headers["set-cookie"]).toBeUndefined();
    }
  });

  it("throttles brute force with 429 and Retry-After", async () => {
    const { app } = await setup();
    for (let i = 0; i < 5; i++) await login(app, `wrong-${i}`);

    const response = await login(app);

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe("TOO_MANY_LOGIN_ATTEMPTS");
    expect(Number(response.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("counts failures per client IP behind the trusted proxies (Traefik -> nginx)", async () => {
    const { app } = await setup();
    const fromClient = (ip: string, email: string) =>
      request(app)
        .post("/auth/login")
        .set("X-Forwarded-For", `${ip}, 10.0.0.2`)
        .send({ email, password: "wrong" });
    for (let i = 0; i < 20; i++) await fromClient("203.0.113.1", `user${i}@example.com`);

    expect((await fromClient("203.0.113.1", "fresh@example.com")).status).toBe(429);
    expect((await fromClient("203.0.113.2", "fresh@example.com")).status).toBe(401);
  });
});

describe("session routes", () => {
  it("answers 401 without a session", async () => {
    const { app } = await setup();

    for (const response of [
      await request(app).get("/auth/me"),
      await request(app).post("/auth/logout"),
      await request(app).post("/auth/change-password").send({}),
    ]) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    }
  });

  it("answers the current user with a valid session cookie", async () => {
    const { app } = await setup();
    const cookie = await sessionCookie(app);

    const response = await request(app).get("/auth/me").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: "Ana", role: "SELLER" });
  });

  it("logs out: clears the cookie and the session stops working", async () => {
    const { app } = await setup();
    const cookie = await sessionCookie(app);

    const response = await request(app).post("/auth/logout").set("Cookie", cookie);

    expect(response.status).toBe(204);
    expect(String(response.headers["set-cookie"])).toMatch(
      new RegExp(`^${SESSION_COOKIE_NAME}=;.*Expires=Thu, 01 Jan 1970`),
    );
    expect((await request(app).get("/auth/me").set("Cookie", cookie)).status).toBe(401);
  });
});

describe("forced password change", () => {
  it("allows only me, change-password and logout until the password is changed", async () => {
    const { app } = await setup({}, true);
    const cookie = await sessionCookie(app);

    const blocked = await request(app).get("/payment-methods").set("Cookie", cookie);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
    expect((await request(app).get("/auth/me").set("Cookie", cookie)).status).toBe(200);

    const changed = await request(app)
      .post("/auth/change-password")
      .set("Cookie", cookie)
      .send({ currentPassword: PASSWORD, newPassword: "a-brand-new-password" });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ mustChangePassword: false });

    expect((await request(app).get("/payment-methods").set("Cookie", cookie)).status).toBe(200);
  });

  it("rejects a wrong current password with 422", async () => {
    const { app } = await setup({}, true);
    const cookie = await sessionCookie(app);

    const response = await request(app)
      .post("/auth/change-password")
      .set("Cookie", cookie)
      .send({ currentPassword: "wrong", newPassword: "a-brand-new-password" });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("INVALID_CURRENT_PASSWORD");
  });
});

describe("session enforcement", () => {
  it("lets /health and /auth/login through without a session", async () => {
    const { app } = await setup();

    expect((await request(app).get("/health")).status).toBe(200);
    expect((await login(app)).status).toBe(200);
  });

  it.each([
    ["GET", "/orders"],
    ["GET", "/orders/1"],
    ["POST", "/orders"],
    ["GET", "/customers"],
    ["GET", "/products"],
    ["GET", "/payment-methods"],
    ["GET", "/business-profile"],
    ["GET", "/users"],
    ["GET", "/auth/me"],
    ["GET", "/nope"],
  ] as const)("answers 401 to %s %s without a session", async (method, path) => {
    const { app } = await setup();

    const response =
      method === "GET" ? await request(app).get(path) : await request(app).post(path).send({});

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("serves the pre-existing routes with a session", async () => {
    const { app } = await setup();
    const cookie = await sessionCookie(app);

    for (const path of ["/orders", "/customers", "/payment-methods", "/business-profile"]) {
      expect((await request(app).get(path).set("Cookie", cookie)).status).toBe(200);
    }
  });
});

describe("cross-site request protection", () => {
  it("rejects state-changing requests a browser marks as cross-site", async () => {
    const { app } = await setup();

    const response = await request(app)
      .post("/auth/login")
      .set("Sec-Fetch-Site", "cross-site")
      .send({ email: "ana@example.com", password: PASSWORD });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("CROSS_SITE_REQUEST");
  });

  it("rejects an Origin that does not match the Host when Sec-Fetch-Site is missing", async () => {
    const { app } = await setup();

    const response = await request(app)
      .post("/auth/login")
      .set("Host", "pedidos.example.com")
      .set("Origin", "https://evil.example")
      .send({ email: "ana@example.com", password: PASSWORD });

    expect(response.status).toBe(403);
  });

  it("accepts same-origin requests and reads that are cross-site", async () => {
    const { app } = await setup();

    const sameOrigin = await request(app)
      .post("/auth/login")
      .set("Sec-Fetch-Site", "same-origin")
      .send({ email: "ana@example.com", password: PASSWORD });
    const matchingOrigin = await request(app)
      .post("/auth/login")
      .set("Host", "pedidos.example.com")
      .set("Origin", "https://pedidos.example.com")
      .send({ email: "ana@example.com", password: PASSWORD });
    const crossSiteRead = await request(app)
      .get("/payment-methods")
      .set("Cookie", await sessionCookie(app))
      .set("Sec-Fetch-Site", "cross-site");

    expect(sameOrigin.status).toBe(200);
    expect(matchingOrigin.status).toBe(200);
    expect(crossSiteRead.status).toBe(200);
  });
});
