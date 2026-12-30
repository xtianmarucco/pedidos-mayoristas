import { describe, expect, it } from "vitest";

import { TooManyRequestsError } from "../../common/errors.js";
import { LoginRateLimiter } from "./login-rate-limiter.js";

const limits = { maxFailuresPerEmail: 3, maxFailuresPerIp: 5, windowMs: 60_000 };
const at = (ms: number) => new Date(Date.UTC(2026, 11, 30) + ms);

function fail(limiter: LoginRateLimiter, times: number, ip: string, email: string, now = at(0)) {
  for (let i = 0; i < times; i++) limiter.recordFailure(ip, email, now);
}

describe("LoginRateLimiter", () => {
  it("blocks an email after too many failures, from any IP", () => {
    const limiter = new LoginRateLimiter(limits);
    fail(limiter, 3, "1.1.1.1", "a@b.co");

    expect(() => limiter.assertAllowed("2.2.2.2", "a@b.co", at(1))).toThrow(TooManyRequestsError);
    expect(() => limiter.assertAllowed("2.2.2.2", "other@b.co", at(1))).not.toThrow();
  });

  it("blocks an IP after too many failures, for any email", () => {
    const limiter = new LoginRateLimiter(limits);
    ["a", "b", "c", "d", "e"].forEach((name) => fail(limiter, 1, "1.1.1.1", `${name}@b.co`));

    expect(() => limiter.assertAllowed("1.1.1.1", "new@b.co", at(1))).toThrow(TooManyRequestsError);
    expect(() => limiter.assertAllowed("9.9.9.9", "new@b.co", at(1))).not.toThrow();
  });

  it("allows attempts again once the window has passed, with the remaining wait reported", () => {
    const limiter = new LoginRateLimiter(limits);
    fail(limiter, 3, "1.1.1.1", "a@b.co");

    let error: unknown;
    try {
      limiter.assertAllowed("1.1.1.1", "a@b.co", at(15_000));
    } catch (caught) {
      error = caught;
    }
    expect(error).toMatchObject({ code: "TOO_MANY_LOGIN_ATTEMPTS", retryAfterSeconds: 45 });
    expect(() => limiter.assertAllowed("1.1.1.1", "a@b.co", at(60_000))).not.toThrow();
  });

  it("forgets the email failures after a successful login", () => {
    const limiter = new LoginRateLimiter(limits);
    fail(limiter, 2, "1.1.1.1", "a@b.co");
    limiter.recordSuccess("a@b.co");
    fail(limiter, 2, "3.3.3.3", "a@b.co");

    expect(() => limiter.assertAllowed("4.4.4.4", "a@b.co", at(1))).not.toThrow();
  });
});
