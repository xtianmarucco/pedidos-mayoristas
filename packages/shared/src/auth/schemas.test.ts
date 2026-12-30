import { describe, expect, it } from "vitest";

import {
  changePasswordRequestSchema,
  emailSchema,
  loginRequestSchema,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "./schemas.js";

describe("emailSchema", () => {
  it("trims and lowercases the email so lookups ignore case", () => {
    expect(emailSchema.parse("  Juan.Perez@Example.COM ")).toBe("juan.perez@example.com");
  });

  it("rejects text that is not an email", () => {
    expect(emailSchema.safeParse("juan").success).toBe(false);
  });
});

describe("loginRequestSchema", () => {
  it("accepts an email and any non-empty password", () => {
    expect(loginRequestSchema.parse({ email: "A@B.co", password: "x" })).toEqual({
      email: "a@b.co",
      password: "x",
    });
  });

  it("rejects an empty or oversized password", () => {
    expect(loginRequestSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
    expect(
      loginRequestSchema.safeParse({
        email: "a@b.co",
        password: "x".repeat(MAX_PASSWORD_LENGTH + 1),
      }).success,
    ).toBe(false);
  });
});

describe("changePasswordRequestSchema", () => {
  it(`requires a new password of at least ${MIN_PASSWORD_LENGTH} characters`, () => {
    const short = "x".repeat(MIN_PASSWORD_LENGTH - 1);
    const ok = "x".repeat(MIN_PASSWORD_LENGTH);

    expect(
      changePasswordRequestSchema.safeParse({ currentPassword: "old", newPassword: short }).success,
    ).toBe(false);
    expect(
      changePasswordRequestSchema.safeParse({ currentPassword: "old", newPassword: ok }).success,
    ).toBe(true);
  });

  it("rejects a new password equal to the current one", () => {
    const password = "same-password-1";

    expect(
      changePasswordRequestSchema.safeParse({ currentPassword: password, newPassword: password })
        .success,
    ).toBe(false);
  });
});
