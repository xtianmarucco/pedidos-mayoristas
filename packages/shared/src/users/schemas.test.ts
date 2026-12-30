import { describe, expect, it } from "vitest";

import { createUserRequestSchema, updateUserRequestSchema } from "./schemas.js";

describe("createUserRequestSchema", () => {
  it("normalizes the email and trims the name", () => {
    expect(
      createUserRequestSchema.parse({ email: " Ana@Example.com ", name: "  Ana ", role: "SELLER" }),
    ).toEqual({ email: "ana@example.com", name: "Ana", role: "SELLER" });
  });

  it("rejects a blank name and an unknown role", () => {
    expect(
      createUserRequestSchema.safeParse({ email: "a@b.co", name: " ", role: "SELLER" }).success,
    ).toBe(false);
    expect(
      createUserRequestSchema.safeParse({ email: "a@b.co", name: "Ana", role: "OWNER" }).success,
    ).toBe(false);
  });
});

describe("updateUserRequestSchema", () => {
  it("accepts any subset of name, role and active", () => {
    expect(updateUserRequestSchema.parse({ active: false })).toEqual({ active: false });
    expect(updateUserRequestSchema.parse({ name: " Bea ", role: "ADMIN" })).toEqual({
      name: "Bea",
      role: "ADMIN",
    });
  });

  it("rejects an empty change and unknown fields", () => {
    expect(updateUserRequestSchema.safeParse({}).success).toBe(false);
    expect(updateUserRequestSchema.safeParse({ email: "x@y.co" }).success).toBe(false);
  });
});
