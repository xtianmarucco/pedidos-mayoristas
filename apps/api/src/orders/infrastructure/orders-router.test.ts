import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import {
  CURRENT_ACCOUNT_PAYMENT_METHOD,
  createTestDependencies,
  InMemoryOrderRepository,
} from "../../test-support/in-memory.js";

function setup() {
  const orders = new InMemoryOrderRepository({
    customers: [
      {
        id: 7,
        name: "KIOSCO ONE",
        address: "AV 9 DE JULIO 3405",
        localityName: "Resistencia",
        postalCode: "3503",
        archived: false,
      },
    ],
    activePriceListId: 3,
    products: [
      { id: 1, code: "74", name: "POTE N2", archived: false, wholesalePriceCents: 1_419_000 },
      { id: 2, code: null, name: "CUCURUCHO", archived: false, wholesalePriceCents: null },
    ],
    nextOrderNumber: 3261,
  });
  return { orders, app: createApp(createTestDependencies({ orders })) };
}

const body = {
  customerId: 7,
  paymentMethodId: CURRENT_ACCOUNT_PAYMENT_METHOD.id,
  priceMode: "CASH",
  items: [{ productId: 1, quantity: 2 }],
};

describe("POST /orders", () => {
  it("creates the order and answers 201 with the full order", async () => {
    const { app } = setup();

    const response = await request(app).post("/orders").send(body);

    expect(response.status).toBe(201);
    expect(response.headers["location"]).toBe("/orders/1");
    expect(response.body).toEqual({
      id: 1,
      number: 3261,
      issuedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      customerId: 7,
      customerName: "KIOSCO ONE",
      customerAddress: "AV 9 DE JULIO 3405",
      localityName: "Resistencia",
      postalCode: "3503",
      priceListId: 3,
      paymentMethod: { id: 2, code: "CURRENT_ACCOUNT", name: "Cuenta corriente" },
      priceMode: "CASH",
      fulfillmentStatus: "PENDING",
      paymentStatus: "UNPAID",
      observation: null,
      totalCents: 2_580_000,
      items: [
        {
          id: 1,
          productId: 1,
          productCode: "74",
          productName: "POTE N2",
          quantity: 2,
          listUnitPriceCents: 1_419_000,
          unitPriceCents: 1_290_000,
          lineTotalCents: 2_580_000,
        },
      ],
    });
  });

  it("answers 400 with issue paths for an invalid body", async () => {
    const { app, orders } = setup();

    const response = await request(app)
      .post("/orders")
      .send({
        ...body,
        items: [
          { productId: 1, quantity: 0 },
          { productId: 1, quantity: 1 },
        ],
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toEqual([
      expect.objectContaining({ path: "items.0.quantity" }),
      { path: "items.1.productId", message: "Duplicate product 1" },
    ]);
    expect(orders.state.orders).toHaveLength(0);
  });

  it("answers 400 when the body is missing", async () => {
    const { app } = setup();

    const response = await request(app).post("/orders");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 422 when a product has no wholesale price", async () => {
    const { app } = setup();

    const response = await request(app)
      .post("/orders")
      .send({ ...body, items: [{ productId: 2, quantity: 1 }] });

    expect(response.status).toBe(422);
    expect(response.body).toEqual({
      error: {
        code: "PRODUCT_WITHOUT_PRICE",
        message: "Some products have no wholesale price in the active price list",
        details: { productIds: [2] },
      },
    });
  });
});

describe("GET /orders", () => {
  it("lists order summaries newest first with the page", async () => {
    const { app } = setup();
    await request(app).post("/orders").send(body);
    await request(app).post("/orders").send(body);

    const response = await request(app).get("/orders").query({ limit: "1" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      limit: 1,
      offset: 0,
      orders: [
        {
          id: expect.any(Number),
          number: 3262,
          issuedAt: expect.any(String),
          customerName: "KIOSCO ONE",
          paymentMethod: { id: 2, code: "CURRENT_ACCOUNT", name: "Cuenta corriente" },
          priceMode: "CASH",
          totalCents: 2_580_000,
          fulfillmentStatus: "PENDING",
          paymentStatus: "UNPAID",
        },
      ],
    });
  });

  it("answers 400 for a limit above 200", async () => {
    const { app } = setup();

    const response = await request(app).get("/orders").query({ limit: "201" });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([expect.objectContaining({ path: "limit" })]);
  });
});

describe("GET /orders/:id", () => {
  it("returns the full order", async () => {
    const { app } = setup();
    const created = await request(app).post("/orders").send(body);

    const response = await request(app).get(`/orders/${created.body.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(created.body);
  });

  it("answers 404 for a missing order", async () => {
    const { app } = setup();

    const response = await request(app).get("/orders/999");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Order 999 not found" },
    });
  });

  it("answers 400 for a non-integer id", async () => {
    const { app } = setup();

    const response = await request(app).get("/orders/abc");

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      details: [expect.objectContaining({ path: "id" })],
    });
  });
});
