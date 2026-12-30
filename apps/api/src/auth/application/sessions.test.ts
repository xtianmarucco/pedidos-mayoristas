import { describe, expect, it } from "vitest";

import { FakePasswordHasher, InMemoryUserStore } from "../../test-support/in-memory.js";
import { hashSessionToken } from "./session-tokens.js";
import {
  AuthenticateSession,
  Logout,
  SESSION_LIFETIME_MS,
  SESSION_REFRESH_INTERVAL_MS,
} from "./sessions.js";

const start = new Date("2026-12-30T12:00:00Z");
const later = (ms: number) => new Date(start.getTime() + ms);

async function setup() {
  const store = new InMemoryUserStore();
  const user = await store.addUser({
    email: "ana@example.com",
    name: "Ana",
    role: "SELLER",
    passwordHash: await new FakePasswordHasher().hash("pw"),
    mustChangePassword: false,
  });
  const token = "token-1";
  await store.createSession({
    tokenHash: hashSessionToken(token),
    userId: user.id,
    expiresAt: later(SESSION_LIFETIME_MS),
  });
  return { store, user, token };
}

describe("AuthenticateSession", () => {
  it("returns the session user without rewriting a recently refreshed session", async () => {
    const { store, user, token } = await setup();

    const session = await new AuthenticateSession(store, () => later(60_000)).execute(token);

    expect(session).toMatchObject({ user: { id: user.id, name: "Ana" }, refreshed: false });
    expect(store.sessions[0]?.expiresAt).toEqual(later(SESSION_LIFETIME_MS));
  });

  it("slides the expiry when the session is used after the refresh interval", async () => {
    const { store, token } = await setup();
    const now = later(SESSION_REFRESH_INTERVAL_MS + 1);

    const session = await new AuthenticateSession(store, () => now).execute(token);

    expect(session).toMatchObject({ refreshed: true });
    expect(store.sessions[0]?.expiresAt).toEqual(new Date(now.getTime() + SESSION_LIFETIME_MS));
  });

  it("rejects and deletes an expired session", async () => {
    const { store, token } = await setup();

    const session = await new AuthenticateSession(store, () => later(SESSION_LIFETIME_MS)).execute(
      token,
    );

    expect(session).toBeNull();
    expect(store.sessions).toEqual([]);
  });

  it("rejects an unknown token and a deactivated user", async () => {
    const { store, user, token } = await setup();
    const authenticate = new AuthenticateSession(store, () => later(1));

    expect(await authenticate.execute("unknown")).toBeNull();
    store.deactivate(user.id, later(1));
    expect(await authenticate.execute(token)).toBeNull();
  });
});

describe("Logout", () => {
  it("deletes the session", async () => {
    const { store, token } = await setup();

    await new Logout(store).execute(hashSessionToken(token));

    expect(store.sessions).toEqual([]);
  });
});
