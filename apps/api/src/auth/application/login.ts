import { UnauthorizedError } from "../../common/errors.js";
import type { AuthenticatedUser } from "../domain/authenticated-user.js";
import type { AuthRepository, Clock } from "./auth-repository.js";
import type { LoginRateLimiter } from "./login-rate-limiter.js";
import type { PasswordHasher } from "./password-hasher.js";
import { hashSessionToken, newSessionToken } from "./session-tokens.js";
import { SESSION_LIFETIME_MS } from "./sessions.js";

export interface LoginInput {
  /** Normalized (trimmed, lowercased). */
  readonly email: string;
  readonly password: string;
  readonly clientIp: string;
}

export interface LoginResult {
  readonly user: AuthenticatedUser;
  /** Raw session token for the cookie; only its hash is stored. */
  readonly token: string;
  readonly expiresAt: Date;
}

/** Same answer for every failure, so it never reveals whether the email exists. */
export const invalidCredentials = () =>
  new UnauthorizedError("INVALID_CREDENTIALS", "Invalid email or password");

/** Checks email and password (throttled) and opens a new session. */
export class Login {
  /** Hash checked when the email is unknown, so both cases take about the same time. */
  private dummyHash: Promise<string> | undefined;

  constructor(
    private readonly auth: AuthRepository,
    private readonly hasher: PasswordHasher,
    private readonly limiter: LoginRateLimiter,
    private readonly now: Clock = () => new Date(),
  ) {}

  async execute({ email, password, clientIp }: LoginInput): Promise<LoginResult> {
    // Counted as a failure from here on (before any `await`) until it succeeds.
    this.limiter.beginAttempt(clientIp, email, this.now());

    const credentials = await this.auth.findCredentialsByEmail(email);
    const passwordMatches = credentials
      ? await this.hasher.verify(credentials.passwordHash, password)
      : await this.verifyAgainstDummy(password);
    if (!credentials || !passwordMatches || !credentials.active) {
      throw invalidCredentials();
    }
    this.limiter.recordSuccess(clientIp, email, this.now());

    const now = this.now();
    await this.auth.deleteExpiredSessions(now);
    const token = newSessionToken();
    const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
    await this.auth.createSession({
      tokenHash: hashSessionToken(token),
      userId: credentials.user.id,
      expiresAt,
    });
    return { user: credentials.user, token, expiresAt };
  }

  private async verifyAgainstDummy(password: string): Promise<false> {
    // A failed hash is forgotten, so the next unknown-email login retries it instead of failing
    // until restart.
    this.dummyHash ??= this.hasher.hash("timing-equalizer").catch((error: unknown) => {
      this.dummyHash = undefined;
      throw error;
    });
    await this.hasher.verify(await this.dummyHash, password);
    return false;
  }
}
