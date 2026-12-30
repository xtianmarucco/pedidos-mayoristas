import { BusinessRuleError, UnauthorizedError } from "../../common/errors.js";
import type { AuthenticatedUser } from "../domain/authenticated-user.js";
import type { AuthRepository, Clock } from "./auth-repository.js";
import type { LoginRateLimiter } from "./login-rate-limiter.js";
import type { PasswordHasher } from "./password-hasher.js";

export interface ChangePasswordInput {
  readonly userId: number;
  /** The session making the change; it stays open while every other one is revoked. */
  readonly currentTokenHash: string;
  readonly clientIp: string;
  readonly currentPassword: string;
  readonly newPassword: string;
}

/**
 * Replaces the user's password after checking the current one, clears the must-change flag and
 * logs out every other device. Wrong current passwords count as login failures (throttled).
 */
export class ChangePassword {
  constructor(
    private readonly auth: AuthRepository,
    private readonly hasher: PasswordHasher,
    private readonly limiter: LoginRateLimiter,
    private readonly now: Clock = () => new Date(),
  ) {}

  async execute(input: ChangePasswordInput): Promise<AuthenticatedUser> {
    const credentials = await this.auth.findCredentialsById(input.userId);
    if (!credentials || !credentials.active) {
      throw new UnauthorizedError("UNAUTHENTICATED", "A valid session is required");
    }
    const { email } = credentials.user;
    // Counted as a failure from here on (before the next `await`) until it succeeds.
    this.limiter.beginAttempt(input.clientIp, email, this.now());

    if (!(await this.hasher.verify(credentials.passwordHash, input.currentPassword))) {
      throw new BusinessRuleError("INVALID_CURRENT_PASSWORD", "The current password is incorrect");
    }
    this.limiter.recordSuccess(input.clientIp, email, this.now());

    const passwordHash = await this.hasher.hash(input.newPassword);
    const user = await this.auth.setPassword(input.userId, passwordHash, false);
    await this.auth.deleteUserSessions(input.userId, input.currentTokenHash);
    return user;
  }
}
