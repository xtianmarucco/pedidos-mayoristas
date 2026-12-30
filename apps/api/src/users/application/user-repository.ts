import type { UserRole } from "@pedidos/shared";

import type { UserAccount } from "../domain/user-account.js";

export interface NewUserAccount {
  /** Normalized (trimmed, lowercased). */
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly passwordHash: string;
  readonly mustChangePassword: boolean;
}

export interface UserAccountChanges {
  readonly name?: string | undefined;
  readonly role?: UserRole | undefined;
  /** A date deactivates, null reactivates, undefined leaves it as it is. */
  readonly deactivatedAt?: Date | null | undefined;
}

/** Operations run inside one transaction while changing an account. */
export interface UserAccountStore {
  /**
   * Ids of the active admins, locked until the transaction ends, so concurrent changes cannot
   * both remove "the other" last admin.
   */
  lockActiveAdminIds(): Promise<number[]>;
  findById(id: number): Promise<UserAccount | null>;
  update(id: number, changes: UserAccountChanges): Promise<UserAccount>;
}

export interface UserRepository {
  /** Every account, oldest first. */
  list(): Promise<UserAccount[]>;
  findById(id: number): Promise<UserAccount | null>;
  /** Throws `DuplicateEmailError` when the email is taken. */
  create(user: NewUserAccount): Promise<UserAccount>;
  /** Replaces the password with a temporary one the user must change. */
  setTemporaryPassword(id: number, passwordHash: string): Promise<UserAccount>;
  /** Logs the user out everywhere. */
  revokeSessions(userId: number): Promise<void>;
  transaction<T>(work: (store: UserAccountStore) => Promise<T>): Promise<T>;
}
