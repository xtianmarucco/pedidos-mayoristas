import type { UserRole } from "@pedidos/shared";

import type { Clock } from "../../auth/application/auth-repository.js";
import type { PasswordHasher } from "../../auth/application/password-hasher.js";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../common/errors.js";
import { DuplicateEmailError, type UserAccount } from "../domain/user-account.js";
import { generateTemporaryPassword } from "./temporary-password.js";
import type { UserAccountChanges, UserRepository } from "./user-repository.js";

/** Login throttling counters an admin can clear (driven port, the login rate limiter). */
export interface LoginLockouts {
  /** Lets the email try logging in again at once. */
  unlockEmail(email: string): void;
}

export interface UserWithTemporaryPassword {
  readonly user: UserAccount;
  /** In clear only in this result; the store keeps its hash. */
  readonly temporaryPassword: string;
}

export class ListUsers {
  constructor(private readonly users: UserRepository) {}

  execute(): Promise<UserAccount[]> {
    return this.users.list();
  }
}

export interface CreateUserInput {
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
}

/** Creates an account with a generated temporary password that must be changed on login. */
export class CreateUser {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute(input: CreateUserInput): Promise<UserWithTemporaryPassword> {
    const temporaryPassword = generateTemporaryPassword();
    const user = await createAccount(this.users, {
      ...input,
      passwordHash: await this.hasher.hash(temporaryPassword),
      mustChangePassword: true,
    });
    return { user, temporaryPassword };
  }
}

export interface CreateAdminInput {
  readonly email: string;
  readonly name: string;
  /** Chosen by the person running the CLI, so no change is forced. */
  readonly password: string;
}

/** Bootstrap: creates an admin with a password typed in the `create-admin` CLI. */
export class CreateAdmin {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute({ email, name, password }: CreateAdminInput): Promise<UserAccount> {
    return createAccount(this.users, {
      email,
      name,
      role: "ADMIN",
      passwordHash: await this.hasher.hash(password),
      mustChangePassword: false,
    });
  }
}

export interface UpdateUserInput {
  readonly name?: string | undefined;
  readonly role?: UserRole | undefined;
  readonly active?: boolean | undefined;
}

/**
 * Renames, changes the role of, deactivates or reactivates an account. A change that would leave
 * no active admin is rejected; deactivation logs the user out everywhere and reactivation clears
 * the email's login throttling.
 */
export class UpdateUser {
  constructor(
    private readonly users: UserRepository,
    private readonly lockouts: LoginLockouts,
    private readonly now: Clock = () => new Date(),
  ) {}

  async execute(id: number, input: UpdateUserInput): Promise<UserAccount> {
    const updated = await this.users.transaction(async (store) => {
      const activeAdminIds = await store.lockActiveAdminIds();
      const current = await store.findById(id);
      if (!current) throw new NotFoundError(`User ${id} not found`);

      const role = input.role ?? current.role;
      const active = input.active ?? current.active;
      const othersActiveAdmins = activeAdminIds.filter((adminId) => adminId !== id);
      if (!(role === "ADMIN" && active) && othersActiveAdmins.length === 0) {
        throw new BusinessRuleError("LAST_ACTIVE_ADMIN", "At least one active admin must remain");
      }

      const changes: UserAccountChanges = {
        name: input.name,
        role: input.role,
        deactivatedAt: active === current.active ? undefined : active ? null : this.now(),
      };
      return store.update(id, changes);
    });
    if (!updated.active) await this.users.revokeSessions(id);
    if (input.active === true) this.lockouts.unlockEmail(updated.email);
    return updated;
  }
}

/**
 * Gives the account a new temporary password, logs it out everywhere and clears the email's login
 * throttling (the admin unlock path).
 */
export class ResetUserPassword {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly lockouts: LoginLockouts,
  ) {}

  async execute(id: number): Promise<UserWithTemporaryPassword> {
    if (!(await this.users.findById(id))) throw new NotFoundError(`User ${id} not found`);
    const temporaryPassword = generateTemporaryPassword();
    const user = await this.users.setTemporaryPassword(
      id,
      await this.hasher.hash(temporaryPassword),
    );
    await this.users.revokeSessions(id);
    this.lockouts.unlockEmail(user.email);
    return { user, temporaryPassword };
  }
}

async function createAccount(
  users: UserRepository,
  account: Parameters<UserRepository["create"]>[0],
): Promise<UserAccount> {
  try {
    return await users.create(account);
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      throw new ConflictError("EMAIL_TAKEN", "Another user already uses this email");
    }
    throw error;
  }
}
