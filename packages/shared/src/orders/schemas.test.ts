import { describe, expect, it } from "vitest";

import { createOrderRequestSchema, listOrdersQuerySchema } from "./schemas.js";

const validOrder = {
  customerId: 1,
  paymentMethodId: 2,
  items: [
    { productId: 10, quantity: 1 },
    { productId: 11, quantity: 5 },
  ],
};

describe("createOrderRequestSchema", () => {
  it("accepts an order without price mode or observation", () => {
    expect(createOrderRequestSchema.parse(validOrder)).toEqual(validOrder);
  });

  it("accepts a manual price mode and trims the observation", () => {
    expect(
      createOrderRequestSchema.parse({ ...validOrder, priceMode: "CASH", observation: "  ok " }),
    ).toMatchObject({ priceMode: "CASH", observation: "ok" });
  });

  it("rejects an order without items", () => {
    expect(createOrderRequestSchema.safeParse({ ...validOrder, items: [] }).success).toBe(false);
  });

  it.each([0, -1, 1.5, "2"])("rejects quantity %j", (quantity) => {
    const result = createOrderRequestSchema.safeParse({
      ...validOrder,
      items: [{ productId: 10, quantity }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a repeated product, pointing at the repetition", () => {
    const result = createOrderRequestSchema.safeParse({
      ...validOrder,
      items: [
        { productId: 10, quantity: 1 },
        { productId: 11, quantity: 1 },
        { productId: 10, quantity: 2 },
      ],
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ["items", 2, "productId"], message: "Duplicate product 10" }),
    ]);
  });

  it("rejects an unknown price mode", () => {
    expect(createOrderRequestSchema.safeParse({ ...validOrder, priceMode: "CARD" }).success).toBe(
      false,
    );
  });
});

describe("listOrdersQuerySchema", () => {
  it("defaults to the first 50 orders", () => {
    expect(listOrdersQuerySchema.parse({})).toEqual({ limit: 50, offset: 0 });
  });

  it("parses limit and offset from the query string", () => {
    expect(listOrdersQuerySchema.parse({ limit: "200", offset: "40" })).toEqual({
      limit: 200,
      offset: 40,
    });
  });

  it.each([{ limit: "0" }, { limit: "201" }, { limit: "abc" }, { offset: "-1" }])(
    "rejects %j",
    (query) => {
      expect(listOrdersQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});
