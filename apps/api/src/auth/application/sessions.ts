import type { AuthenticatedUser } from "../domain/authenticated-user.js";
import type { AuthRepository, Clock } from "./auth-repository.js";
import { hashSessionToken } from "./session-tokens.js";

/** A session lasts 7 days from its last use. */
export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60_000;
/** The expiry slides at most once per interval, so each request does not write to the database. */
export const SESSION_REFRESH_INTERVAL_MS = 24 * 60 * 60_000;

export interface ActiveSession {
  readonly user: AuthenticatedUser;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  /** True when the expiry was just extended (the cookie should be renewed too). */
  readonly refreshed: boolean;
}

/** Resolves a session token to its user, sliding its expiry; null when it is not valid. */
export class AuthenticateSession {
  constructor(
    private readonly auth: AuthRepository,
    private readonly now: Clock = () => new Date(),
  ) {}

  async execute(token: string): Promise<ActiveSession | null> {
    const tokenHash = hashSessionToken(token);
    const session = await this.auth.findSession(tokenHash);
    if (!session) return null;

    const now = this.now();
    if (session.expiresAt.getTime() <= now.getTime()) {
      await this.auth.deleteSession(tokenHash);
      return null;
    }
    if (!session.userActive) return null;

    const remaining = session.expiresAt.getTime() - now.getTime();
    if (remaining > SESSION_LIFETIME_MS - SESSION_REFRESH_INTERVAL_MS) {
      return { user: session.user, tokenHash, expiresAt: session.expiresAt, refreshed: false };
    }
    const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
    await this.auth.extendSession(tokenHash, expiresAt);
    return { user: session.user, tokenHash, expiresAt, refreshed: true };
  }
}

/** Ends one session. */
export class Logout {
  constructor(private readonly auth: AuthRepository) {}

  execute(tokenHash: string): Promise<void> {
    return this.auth.deleteSession(tokenHash);
  }
}
