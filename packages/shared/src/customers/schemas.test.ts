import { describe, expect, it } from "vitest";

import { searchCustomersQuerySchema } from "./schemas.js";

describe("searchCustomersQuerySchema", () => {
  it("trims the search text", () => {
    expect(searchCustomersQuerySchema.parse({ q: "  kiosco " })).toEqual({ q: "kiosco" });
  });

  it("allows a missing search text", () => {
    expect(searchCustomersQuerySchema.parse({})).toEqual({});
  });

  it("rejects a repeated query parameter", () => {
    expect(searchCustomersQuerySchema.safeParse({ q: ["a", "b"] }).success).toBe(false);
  });

  it("rejects search text longer than 100 characters", () => {
    expect(searchCustomersQuerySchema.safeParse({ q: "x".repeat(101) }).success).toBe(false);
  });
});
