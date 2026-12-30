import { describe, expect, it } from "vitest";

import {
  createOrderRequestSchema,
  listOrdersQuerySchema,
  orderSchema,
  orderSummarySchema,
} from "./schemas.js";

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

describe("orderSummarySchema seller", () => {
  const summary = {
    id: 1,
    number: 3261,
    issuedAt: "2026-12-30T12:00:00.000Z",
    customerName: "KIOSCO ONE",
    paymentMethod: { id: 2, code: "CURRENT_ACCOUNT", name: "Cuenta corriente" },
    priceMode: "LIST",
    totalCents: 100,
    fulfillmentStatus: "PENDING",
    paymentStatus: "UNPAID",
  };

  it("accepts a seller name or null for orders created without a session", () => {
    expect(orderSummarySchema.parse({ ...summary, sellerName: "Ana" }).sellerName).toBe("Ana");
    expect(orderSummarySchema.parse({ ...summary, sellerName: null }).sellerName).toBeNull();
  });

  it("requires the seller name: the API always sends it", () => {
    expect(orderSummarySchema.safeParse(summary).success).toBe(false);
  });

  it("requires the creating user (or null) on a full order", () => {
    const fullOrder = {
      ...summary,
      sellerName: null,
      customerId: 7,
      customerAddress: null,
      localityName: null,
      postalCode: null,
      priceListId: 1,
      observation: null,
      items: [],
    };
    expect(orderSchema.safeParse(fullOrder).success).toBe(false);
    expect(orderSchema.parse({ ...fullOrder, createdByUserId: null }).createdByUserId).toBeNull();
    expect(orderSchema.parse({ ...fullOrder, createdByUserId: 9 }).createdByUserId).toBe(9);
  });
});
