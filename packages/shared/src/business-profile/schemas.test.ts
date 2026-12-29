import { describe, expect, it } from "vitest";

import { businessProfileSchema } from "./schemas.js";

describe("businessProfileSchema", () => {
  it("accepts the receipt header fields with a missing logo", () => {
    const profile = { name: "GRIDO BARRANQUERAS", address: "AV CASTELLI 4140", logoUrl: null };

    expect(businessProfileSchema.parse(profile)).toEqual(profile);
  });

  it("strips internal fields such as the order counter", () => {
    const parsed = businessProfileSchema.parse({
      name: "GRIDO BARRANQUERAS",
      address: "AV CASTELLI 4140",
      logoUrl: "https://example.com/logo.png",
      nextOrderNumber: 3261,
    });

    expect(parsed).not.toHaveProperty("nextOrderNumber");
  });

  it("requires the business name", () => {
    expect(businessProfileSchema.safeParse({ address: "x", logoUrl: null }).success).toBe(false);
  });
});
