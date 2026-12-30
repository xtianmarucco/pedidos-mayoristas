import { TooManyRequestsError } from "../../common/errors.js";

export interface LoginRateLimits {
  /** Failed attempts allowed per email within the window, from any IP. */
  readonly maxFailuresPerEmail: number;
  /** Failed attempts allowed per client IP within the window, for any email. */
  readonly maxFailuresPerIp: number;
  readonly windowMs: number;
}

export const DEFAULT_LOGIN_RATE_LIMITS: LoginRateLimits = {
  maxFailuresPerEmail: 5,
  maxFailuresPerIp: 20,
  windowMs: 15 * 60_000,
};

/** Entries kept before expired ones are swept, so the map cannot grow without bound. */
const SWEEP_THRESHOLD = 10_000;

interface Window {
  count: number;
  resetAt: number;
}

/**
 * Throttles password guessing: too many failures for one email (from any IP) or from one IP (for
 * any email) block further attempts until the window that started with the first failure ends.
 *
 * In memory, per process: enough for the single API instance; counters reset on restart.
 */
export class LoginRateLimiter {
  private readonly failures = new Map<string, Window>();

  constructor(private readonly limits: LoginRateLimits = DEFAULT_LOGIN_RATE_LIMITS) {}

  /** Throws `TooManyRequestsError` while the IP or the email is blocked. */
  assertAllowed(clientIp: string, email: string, now: Date): void {
    const waits = [
      this.blockedFor(ipKey(clientIp), this.limits.maxFailuresPerIp, now),
      this.blockedFor(emailKey(email), this.limits.maxFailuresPerEmail, now),
    ];
    const waitMs = Math.max(...waits);
    if (waitMs > 0) {
      throw new TooManyRequestsError(
        "TOO_MANY_LOGIN_ATTEMPTS",
        "Too many login attempts, try again later",
        Math.ceil(waitMs / 1000),
      );
    }
  }

  recordFailure(clientIp: string, email: string, now: Date): void {
    if (this.failures.size >= SWEEP_THRESHOLD) this.sweep(now);
    this.increment(ipKey(clientIp), now);
    this.increment(emailKey(email), now);
  }

  /** A successful login clears the email's failures (not the IP's). */
  recordSuccess(email: string): void {
    this.failures.delete(emailKey(email));
  }

  private blockedFor(key: string, max: number, now: Date): number {
    const window = this.failures.get(key);
    if (!window || window.resetAt <= now.getTime()) return 0;
    return window.count >= max ? window.resetAt - now.getTime() : 0;
  }

  private increment(key: string, now: Date): void {
    const window = this.failures.get(key);
    if (!window || window.resetAt <= now.getTime()) {
      this.failures.set(key, { count: 1, resetAt: now.getTime() + this.limits.windowMs });
    } else {
      window.count += 1;
    }
  }

  private sweep(now: Date): void {
    for (const [key, window] of this.failures) {
      if (window.resetAt <= now.getTime()) this.failures.delete(key);
    }
  }
}

const ipKey = (ip: string) => `ip:${ip}`;
const emailKey = (email: string) => `email:${email}`;
