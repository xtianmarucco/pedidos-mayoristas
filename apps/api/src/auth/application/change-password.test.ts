import { describe, expect, it } from "vitest";

import { TooManyRequestsError } from "../../common/errors.js";
import { FakePasswordHasher, InMemoryUserStore } from "../../test-support/in-memory.js";
import { ChangePassword } from "./change-password.js";
import { LoginRateLimiter } from "./login-rate-limiter.js";

const now = new Date("2026-12-30T12:00:00Z");

/** A store whose session revocation fails, to prove the password change is all or nothing. */
class FailingRevocationStore extends InMemoryUserStore {
  override async deleteUserSessions(): Promise<void> {
    throw new Error("database unavailable");
  }
}

async function setup(store = new InMemoryUserStore()) {
  const hasher = new FakePasswordHasher();
  const user = await store.addUser({
    email: "ana@example.com",
    name: "Ana",
    role: "SELLER",
    passwordHash: await hasher.hash("temporary-pw"),
    mustChangePassword: true,
  });
  for (const tokenHash of ["current", "other-device"]) {
    await store.createSession({
      tokenHash,
      userId: user.id,
      expiresAt: new Date(now.getTime() + 1),
    });
  }
  const limiter = new LoginRateLimiter({
    maxFailuresPerEmail: 5,
    maxFailuresPerIp: 20,
    windowMs: 60_000,
  });
  const changePassword = new ChangePassword(store, hasher, limiter, () => now);
  return { store, hasher, user, changePassword };
}

describe("ChangePassword", () => {
  it("sets the new password, clears the must-change flag and revokes the other sessions", async () => {
    const { store, hasher, user, changePassword } = await setup();

    const updated = await changePassword.execute({
      userId: user.id,
      currentTokenHash: "current",
      clientIp: "1.1.1.1",
      currentPassword: "temporary-pw",
      newPassword: "my-new-password",
    });

    expect(updated).toMatchObject({ id: user.id, mustChangePassword: false });
    const stored = await store.findCredentialsById(user.id);
    expect(await hasher.verify(stored!.passwordHash, "my-new-password")).toBe(true);
    expect(store.sessions.map(({ tokenHash }) => tokenHash)).toEqual(["current"]);
  });

  it("rejects a wrong current password without changing anything", async () => {
    const { store, user, changePassword } = await setup();

    await expect(
      changePassword.execute({
        userId: user.id,
        currentTokenHash: "current",
        clientIp: "1.1.1.1",
        currentPassword: "wrong",
        newPassword: "my-new-password",
      }),
    ).rejects.toMatchObject({ code: "INVALID_CURRENT_PASSWORD" });
    expect(await store.findCredentialsById(user.id)).toMatchObject({
      user: { mustChangePassword: true },
    });
    expect(store.sessions).toHaveLength(2);
  });

  it("lets no more parallel wrong current passwords reach the check than the limit allows", async () => {
    const { hasher, user, changePassword } = await setup();
    hasher.verifications = 0;

    const results = await Promise.allSettled(
      Array.from({ length: 7 }, (_, i) =>
        changePassword.execute({
          userId: user.id,
          currentTokenHash: "current",
          clientIp: "1.1.1.1",
          currentPassword: `wrong-${i}`,
          newPassword: "my-new-password",
        }),
      ),
    );

    expect(hasher.verifications).toBe(5);
    const reasons = results.map((result) => result.status === "rejected" && result.reason);
    expect(reasons.filter((reason) => reason instanceof TooManyRequestsError)).toHaveLength(2);
  });

  it("keeps the old password when the other sessions cannot be revoked", async () => {
    const { store, hasher, user, changePassword } = await setup(new FailingRevocationStore());

    await expect(
      changePassword.execute({
        userId: user.id,
        currentTokenHash: "current",
        clientIp: "1.1.1.1",
        currentPassword: "temporary-pw",
        newPassword: "my-new-password",
      }),
    ).rejects.toThrow("database unavailable");

    const stored = await store.findCredentialsById(user.id);
    expect(await hasher.verify(stored!.passwordHash, "temporary-pw")).toBe(true);
    expect(stored!.user.mustChangePassword).toBe(true);
    expect(store.sessions).toHaveLength(2);
  });
});
