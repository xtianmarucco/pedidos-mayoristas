import type { AuthenticatedUser } from "../domain/authenticated-user.js";

/** A user with what is needed to check a password. */
export interface UserCredentials {
  readonly user: AuthenticatedUser;
  readonly passwordHash: string;
  /** False once the user was deactivated. */
  readonly active: boolean;
}

export interface NewSession {
  readonly tokenHash: string;
  readonly userId: number;
  readonly expiresAt: Date;
}

export interface StoredSession {
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly user: AuthenticatedUser;
  readonly userActive: boolean;
}

/** Users' credentials and their server-side sessions (driven port). */
export interface AuthRepository {
  /** `email` is already normalized (trimmed, lowercased). */
  findCredentialsByEmail(email: string): Promise<UserCredentials | null>;
  findCredentialsById(userId: number): Promise<UserCredentials | null>;
  /** Replaces the password hash and sets the must-change flag; returns the updated user. */
  setPassword(
    userId: number,
    passwordHash: string,
    mustChangePassword: boolean,
  ): Promise<AuthenticatedUser>;

  createSession(session: NewSession): Promise<void>;
  findSession(tokenHash: string): Promise<StoredSession | null>;
  extendSession(tokenHash: string, expiresAt: Date): Promise<void>;
  deleteSession(tokenHash: string): Promise<void>;
  /** Revokes every session of the user, except `exceptTokenHash` when given. */
  deleteUserSessions(userId: number, exceptTokenHash?: string): Promise<void>;
  /** Housekeeping: removes sessions that expired before `now`. */
  deleteExpiredSessions(now: Date): Promise<void>;
}

/** Current time; injected so tests control expiry. */
export type Clock = () => Date;
