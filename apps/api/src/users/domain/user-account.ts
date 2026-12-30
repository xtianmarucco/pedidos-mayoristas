import type { UserRole } from "@pedidos/shared";

/** A user account as admins manage it (never with its password hash). */
export interface UserAccount {
  readonly id: number;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly active: boolean;
  readonly mustChangePassword: boolean;
  readonly createdAt: Date;
}

/** Raised by the store when another account already uses the email. */
export class DuplicateEmailError extends Error {
  override readonly name = "DuplicateEmailError";

  constructor(readonly email: string) {
    super("Another user already uses this email");
  }
}
