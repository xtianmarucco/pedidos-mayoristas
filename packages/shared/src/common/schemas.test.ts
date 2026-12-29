import { describe, expect, it } from "vitest";

import { idParamSchema, idSchema, MAX_DB_INT, priceModeSchema } from "./schemas.js";

describe("idSchema", () => {
  it("accepts positive integers up to the database integer range", () => {
    expect(idSchema.parse(1)).toBe(1);
    expect(idSchema.parse(MAX_DB_INT)).toBe(MAX_DB_INT);
  });

  it.each([0, -1, 1.5, MAX_DB_INT + 1, "1"])("rejects %s", (value) => {
    expect(idSchema.safeParse(value).success).toBe(false);
  });
});

describe("idParamSchema", () => {
  it("parses a numeric path segment", () => {
    expect(idParamSchema.parse("42")).toBe(42);
  });

  it.each(["abc", "1.5", "-1", "", " 1", "0", "9999999999"])("rejects %j", (value) => {
    expect(idParamSchema.safeParse(value).success).toBe(false);
  });
});

describe("priceModeSchema", () => {
  it("accepts LIST and CASH only", () => {
    expect(priceModeSchema.parse("LIST")).toBe("LIST");
    expect(priceModeSchema.parse("CASH")).toBe("CASH");
    expect(priceModeSchema.safeParse("cash").success).toBe(false);
  });
});
