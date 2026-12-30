import { isUniqueViolation } from "../../db/unique-violation.js";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type {
  NewUserAccount,
  UserAccountChanges,
  UserAccountStore,
  UserRepository,
} from "../application/user-repository.js";
import { DuplicateEmailError, type UserAccount } from "../domain/user-account.js";

/** Unique index on `users.email` (migration `users_sessions`). */
const EMAIL_INDEX = "users_email_key";

const accountSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  mustChangePassword: true,
  deactivatedAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type AccountRow = Prisma.UserGetPayload<{ select: typeof accountSelect }>;

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(): Promise<UserAccount[]> {
    const rows = await this.prisma.user.findMany({ orderBy: { id: "asc" }, select: accountSelect });
    return rows.map(toAccount);
  }

  findById(id: number): Promise<UserAccount | null> {
    return findAccount(this.prisma, id);
  }

  async create(user: NewUserAccount): Promise<UserAccount> {
    try {
      return toAccount(await this.prisma.user.create({ data: user, select: accountSelect }));
    } catch (error) {
      if (isUniqueViolation(error, "email", EMAIL_INDEX)) throw new DuplicateEmailError(user.email);
      throw error;
    }
  }

  async setTemporaryPassword(id: number, passwordHash: string): Promise<UserAccount> {
    return toAccount(
      await this.prisma.user.update({
        where: { id },
        data: { passwordHash, mustChangePassword: true },
        select: accountSelect,
      }),
    );
  }

  async revokeSessions(userId: number): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  transaction<T>(work: (store: UserAccountStore) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => work(new PrismaUserAccountStore(tx)));
  }
}

class PrismaUserAccountStore implements UserAccountStore {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  async lockActiveAdminIds(): Promise<number[]> {
    const rows = await this.tx.$queryRaw<Array<{ id: number }>>`
      SELECT "id" FROM "users"
      WHERE "role" = 'ADMIN' AND "deactivatedAt" IS NULL
      ORDER BY "id"
      FOR UPDATE`;
    return rows.map(({ id }) => id);
  }

  findById(id: number): Promise<UserAccount | null> {
    return findAccount(this.tx, id);
  }

  async update(id: number, changes: UserAccountChanges): Promise<UserAccount> {
    return toAccount(
      await this.tx.user.update({
        where: { id },
        data: {
          ...(changes.name !== undefined && { name: changes.name }),
          ...(changes.role !== undefined && { role: changes.role }),
          ...(changes.deactivatedAt !== undefined && { deactivatedAt: changes.deactivatedAt }),
        },
        select: accountSelect,
      }),
    );
  }
}

async function findAccount(
  client: PrismaClient | Prisma.TransactionClient,
  id: number,
): Promise<UserAccount | null> {
  const row = await client.user.findUnique({ where: { id }, select: accountSelect });
  return row && toAccount(row);
}

function toAccount({ deactivatedAt, ...row }: AccountRow): UserAccount {
  return { ...row, active: deactivatedAt === null };
}
