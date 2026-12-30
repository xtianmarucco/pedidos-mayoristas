import type { PrismaClient } from "../../generated/prisma/client.js";
import type {
  AuthRepository,
  NewSession,
  StoredSession,
  UserCredentials,
} from "../application/auth-repository.js";
import type { AuthenticatedUser } from "../domain/authenticated-user.js";

const userSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  mustChangePassword: true,
} as const;

const credentialsSelect = { ...userSelect, passwordHash: true, deactivatedAt: true } as const;

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    const found = await this.prisma.user.findUnique({
      where: { email },
      select: credentialsSelect,
    });
    return found && toCredentials(found);
  }

  async findCredentialsById(userId: number): Promise<UserCredentials | null> {
    const found = await this.prisma.user.findUnique({
      where: { id: userId },
      select: credentialsSelect,
    });
    return found && toCredentials(found);
  }

  async changePassword(
    userId: number,
    passwordHash: string,
    keepTokenHash: string,
  ): Promise<AuthenticatedUser> {
    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: false },
        select: userSelect,
      }),
      this.prisma.session.deleteMany({ where: { userId, tokenHash: { not: keepTokenHash } } }),
    ]);
    return user;
  }

  async createSession(session: NewSession): Promise<void> {
    await this.prisma.session.create({ data: session });
  }

  async findSession(tokenHash: string): Promise<StoredSession | null> {
    const found = await this.prisma.session.findUnique({
      where: { tokenHash },
      select: {
        tokenHash: true,
        expiresAt: true,
        user: { select: { ...userSelect, deactivatedAt: true } },
      },
    });
    if (!found) return null;
    const { deactivatedAt, ...user } = found.user;
    return {
      tokenHash: found.tokenHash,
      expiresAt: found.expiresAt,
      user,
      userActive: deactivatedAt === null,
    };
  }

  async extendSession(tokenHash: string, expiresAt: Date): Promise<void> {
    // `updateMany`: a session deleted meanwhile (logout elsewhere) is not an error.
    await this.prisma.session.updateMany({ where: { tokenHash }, data: { expiresAt } });
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { tokenHash } });
  }

  async deleteUserSessions(userId: number, exceptTokenHash?: string): Promise<void> {
    await this.prisma.session.deleteMany({
      where:
        exceptTokenHash === undefined
          ? { userId }
          : { userId, tokenHash: { not: exceptTokenHash } },
    });
  }

  async deleteExpiredSessions(now: Date): Promise<void> {
    await this.prisma.session.deleteMany({ where: { expiresAt: { lte: now } } });
  }
}

function toCredentials({
  passwordHash,
  deactivatedAt,
  ...user
}: AuthenticatedUser & { passwordHash: string; deactivatedAt: Date | null }): UserCredentials {
  return { user, passwordHash, active: deactivatedAt === null };
}
