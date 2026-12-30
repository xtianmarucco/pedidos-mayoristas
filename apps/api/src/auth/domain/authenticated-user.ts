import type { UserRole } from "@pedidos/shared";

/** The user behind a valid session, as every request sees it. */
export interface AuthenticatedUser {
  readonly id: number;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  /** While true, only reading the session, changing the password and logging out are allowed. */
  readonly mustChangePassword: boolean;
}
