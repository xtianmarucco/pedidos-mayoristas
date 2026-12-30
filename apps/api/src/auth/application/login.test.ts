import { describe, expect, it } from "vitest";

import { TooManyRequestsError, UnauthorizedError } from "../../common/errors.js";
import { FakePasswordHasher, InMemoryUserStore } from "../../test-support/in-memory.js";
import { hashSessionToken } from "./session-tokens.js";
import { Login } from "./login.js";
import { LoginRateLimiter } from "./login-rate-limiter.js";
import { SESSION_LIFETIME_MS } from "./sessions.js";

const now = new Date("2026-12-30T12:00:00Z");

async function setup() {
  const store = new InMemoryUserStore();
  const hasher = new FakePasswordHasher();
  const seller = await store.addUser({
    email: "ana@example.com",
    name: "Ana",
    role: "SELLER",
    passwordHash: await hasher.hash("correct-password"),
    mustChangePassword: false,
  });
  const limiter = new LoginRateLimiter({
    maxFailuresPerEmail: 2,
    maxFailuresPerIp: 10,
    windowMs: 60_000,
  });
  const login = new Login(store, hasher, limiter, () => now);
  return { store, hasher, seller, login };
}

const attempt = (password: string, email = "ana@example.com") => ({
  email,
  password,
  clientIp: "1.1.1.1",
});

describe("Login", () => {
  it("opens a 7-day session storing only the token hash", async () => {
    const { store, seller, login } = await setup();

    const result = await login.execute(attempt("correct-password"));

    expect(result.user).toEqual({
      id: seller.id,
      email: "ana@example.com",
      name: "Ana",
      role: "SELLER",
      mustChangePassword: false,
    });
    expect(result.expiresAt).toEqual(new Date(now.getTime() + SESSION_LIFETIME_MS));
    expect(store.sessions).toEqual([
      expect.objectContaining({ tokenHash: hashSessionToken(result.token), userId: seller.id }),
    ]);
    expect(store.sessions[0]?.tokenHash).not.toBe(result.token);
  });

  it("answers the same generic error for a wrong password, an unknown email and a deactivated user", async () => {
    const { store, seller, login } = await setup();
    const unknown = await login.execute(attempt("x", "nobody@example.com")).catch((e) => e);
    const wrong = await login.execute(attempt("wrong")).catch((e) => e);
    store.deactivate(seller.id, now);
    const deactivated = await login.execute(attempt("correct-password")).catch((e) => e);

    for (const error of [unknown, wrong, deactivated]) {
      expect(error).toBeInstanceOf(UnauthorizedError);
      expect(error).toMatchObject({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
    }
    expect(store.sessions).toEqual([]);
  });

  it("throttles repeated failures even when the password is then right", async () => {
    const { login } = await setup();
    await login.execute(attempt("wrong-1")).catch(() => undefined);
    await login.execute(attempt("wrong-2")).catch(() => undefined);

    await expect(login.execute(attempt("correct-password"))).rejects.toBeInstanceOf(
      TooManyRequestsError,
    );
  });

  it("lets no more parallel guesses reach the password check than the limit allows", async () => {
    const { hasher, login } = await setup();

    const results = await Promise.allSettled(
      Array.from({ length: 6 }, (_, i) => login.execute(attempt(`wrong-${i}`))),
    );

    expect(hasher.verifications).toBe(2);
    const reasons = results.map((result) => result.status === "rejected" && result.reason);
    expect(reasons.filter((reason) => reason instanceof TooManyRequestsError)).toHaveLength(4);
  });

  it("retries the timing-equalizer hash after it failed, still counting unknown emails as failures", async () => {
    const store = new InMemoryUserStore();
    const flakyHasher = new (class extends FakePasswordHasher {
      private failuresLeft = 1;

      override async hash(password: string): Promise<string> {
        if (this.failuresLeft-- > 0) throw new Error("hasher unavailable");
        return super.hash(password);
      }
    })();
    const limiter = new LoginRateLimiter({
      maxFailuresPerEmail: 2,
      maxFailuresPerIp: 10,
      windowMs: 60_000,
    });
    const login = new Login(store, flakyHasher, limiter, () => now);
    const unknown = () => login.execute(attempt("x", "nobody@example.com"));

    await expect(unknown()).rejects.toThrow("hasher unavailable");
    await expect(unknown()).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    await expect(unknown()).rejects.toBeInstanceOf(TooManyRequestsError);
  });
});
