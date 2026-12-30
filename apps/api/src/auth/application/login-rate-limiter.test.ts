import { describe, expect, it } from "vitest";

import { TooManyRequestsError } from "../../common/errors.js";
import { LoginRateLimiter } from "./login-rate-limiter.js";

const limits = { maxFailuresPerEmail: 3, maxFailuresPerIp: 5, windowMs: 60_000 };
const at = (ms: number) => new Date(Date.UTC(2026, 11, 30) + ms);

/** Starts attempts that never succeed, so each one stays counted as a failure. */
function fail(limiter: LoginRateLimiter, times: number, ip: string, email: string, now = at(0)) {
  for (let i = 0; i < times; i++) limiter.beginAttempt(ip, email, now);
}

describe("LoginRateLimiter", () => {
  it("blocks an email after too many failures, from any IP", () => {
    const limiter = new LoginRateLimiter(limits);
    fail(limiter, 3, "1.1.1.1", "a@b.co");

    expect(() => limiter.beginAttempt("2.2.2.2", "a@b.co", at(1))).toThrow(TooManyRequestsError);
    expect(() => limiter.beginAttempt("2.2.2.2", "other@b.co", at(1))).not.toThrow();
  });

  it("unlocks an email from every IP on request, keeping the IP limits", () => {
    const limiter = new LoginRateLimiter(limits);
    fail(limiter, 3, "1.1.1.1", "a@b.co");
    fail(limiter, 2, "1.1.1.1", "z@b.co");

    limiter.unlockEmail("a@b.co");

    expect(() => limiter.beginAttempt("2.2.2.2", "a@b.co", at(1))).not.toThrow();
    expect(() => limiter.beginAttempt("1.1.1.1", "a@b.co", at(1))).toThrow(TooManyRequestsError);
  });

  it("blocks an IP after too many failures, for any email", () => {
    const limiter = new LoginRateLimiter(limits);
    ["a", "b", "c", "d", "e"].forEach((name) => fail(limiter, 1, "1.1.1.1", `${name}@b.co`));

    expect(() => limiter.beginAttempt("1.1.1.1", "new@b.co", at(1))).toThrow(TooManyRequestsError);
    expect(() => limiter.beginAttempt("9.9.9.9", "new@b.co", at(1))).not.toThrow();
  });

  it("counts an attempt as soon as it begins, before its outcome is known", () => {
    const limiter = new LoginRateLimiter(limits);
    fail(limiter, 3, "1.1.1.1", "a@b.co");

    expect(() => limiter.beginAttempt("1.1.1.1", "a@b.co", at(0))).toThrow(TooManyRequestsError);
  });

  it("allows attempts again once the window has passed, with the remaining wait reported", () => {
    const limiter = new LoginRateLimiter(limits);
    fail(limiter, 3, "1.1.1.1", "a@b.co");

    let error: unknown;
    try {
      limiter.beginAttempt("1.1.1.1", "a@b.co", at(15_000));
    } catch (caught) {
      error = caught;
    }
    expect(error).toMatchObject({ code: "TOO_MANY_LOGIN_ATTEMPTS", retryAfterSeconds: 45 });
    expect(() => limiter.beginAttempt("1.1.1.1", "a@b.co", at(60_000))).not.toThrow();
  });

  it("forgets the email failures after a successful attempt", () => {
    const limiter = new LoginRateLimiter(limits);
    fail(limiter, 2, "1.1.1.1", "a@b.co");
    limiter.beginAttempt("1.1.1.1", "a@b.co", at(0));
    limiter.recordSuccess("1.1.1.1", "a@b.co", at(0));
    fail(limiter, 2, "3.3.3.3", "a@b.co");

    expect(() => limiter.beginAttempt("4.4.4.4", "a@b.co", at(1))).not.toThrow();
  });

  it("does not count successful attempts against the IP", () => {
    const limiter = new LoginRateLimiter(limits);
    for (let i = 0; i < 10; i++) {
      limiter.beginAttempt("1.1.1.1", `user-${i}@b.co`, at(0));
      limiter.recordSuccess("1.1.1.1", `user-${i}@b.co`, at(0));
    }

    expect(() => limiter.beginAttempt("1.1.1.1", "new@b.co", at(1))).not.toThrow();
  });
});
