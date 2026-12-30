import { randomUUID } from "node:crypto";

import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import {
  CURRENT_ACCOUNT_PAYMENT_METHOD,
  createTestDependencies,
  InMemoryOrderRepository,
} from "../../test-support/in-memory.js";
import { signedIn } from "../../test-support/session.js";

/** The app with a signed-in seller, "Ana Pérez" (user 1), on every request. */
async function setup() {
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
  const deps = createTestDependencies({ orders });
  const app = await signedIn(createApp(deps), deps.auth, { name: "Ana Pérez" });
  return { orders, app };
}

/** `POST /orders` with an idempotency key (a fresh one unless given). */
function postOrder(
  app: Awaited<ReturnType<typeof setup>>["app"],
  payload: object,
  key: string = randomUUID(),
) {
  return request(app).post("/orders").set("Idempotency-Key", key).send(payload);
}

const body = {
  customerId: 7,
  paymentMethodId: CURRENT_ACCOUNT_PAYMENT_METHOD.id,
  priceMode: "CASH",
  items: [{ productId: 1, quantity: 2 }],
};

describe("POST /orders", () => {
  it("creates the order and answers 201 with the full order", async () => {
    const { app } = await setup();

    const response = await postOrder(app, body);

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
      createdByUserId: 1,
      sellerName: "Ana Pérez",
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
    const { app, orders } = await setup();

    const response = await postOrder(app, {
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
    const { app } = await setup();

    const response = await request(app).post("/orders").set("Idempotency-Key", randomUUID());

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 422 when a product has no wholesale price", async () => {
    const { app } = await setup();

    const response = await postOrder(app, { ...body, items: [{ productId: 2, quantity: 1 }] });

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

describe("POST /orders idempotency", () => {
  const key = "6f1c2a7e-3b4d-4c5e-8f60-718293a4b5c6";

  it("answers 400 IDEMPOTENCY_KEY_REQUIRED without the header and creates nothing", async () => {
    const { app, orders } = await setup();

    const response = await request(app).post("/orders").send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("IDEMPOTENCY_KEY_REQUIRED");
    expect(orders.state.orders).toHaveLength(0);
  });

  it("answers 400 IDEMPOTENCY_KEY_INVALID when the key is not a UUID", async () => {
    const { app, orders } = await setup();

    const response = await postOrder(app, body, "retry-1");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("IDEMPOTENCY_KEY_INVALID");
    expect(orders.state.orders).toHaveLength(0);
  });

  it("replays a retry with 200, the same order and Idempotent-Replayed", async () => {
    const { app, orders } = await setup();
    const created = await postOrder(app, body, key);

    const retry = await postOrder(app, body, key);

    expect(created.status).toBe(201);
    expect(created.headers["idempotent-replayed"]).toBeUndefined();
    expect(retry.status).toBe(200);
    expect(retry.headers["idempotent-replayed"]).toBe("true");
    expect(retry.headers["location"]).toBe(`/orders/${created.body.id}`);
    expect(retry.body).toEqual(created.body);
    expect(orders.state.orders).toHaveLength(1);
    expect(orders.state.nextOrderNumber).toBe(3262);
  });

  it("answers 422 IDEMPOTENCY_KEY_REUSED for the same key with another payload", async () => {
    const { app, orders } = await setup();
    await postOrder(app, body, key);

    const response = await postOrder(app, { ...body, observation: "Another order" }, key);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
    expect(orders.state.orders).toHaveLength(1);
  });
  it("normalizes the key: an uppercase UUID is stored lowercased and replays in any case", async () => {
    const { app, orders } = await setup();

    const created = await postOrder(app, body, ` ${key.toUpperCase()} `);
    const lowercaseRetry = await postOrder(app, body, key);
    const mixedCaseRetry = await postOrder(
      app,
      body,
      key.slice(0, 18) + key.slice(18).toUpperCase(),
    );

    expect(created.status).toBe(201);
    expect(orders.state.idempotency.map((entry) => entry.key)).toEqual([key]);
    expect(lowercaseRetry.status).toBe(200);
    expect(lowercaseRetry.body).toEqual(created.body);
    expect(mixedCaseRetry.status).toBe(200);
    expect(mixedCaseRetry.body).toEqual(created.body);
    expect(orders.state.orders).toHaveLength(1);
    expect(orders.state.nextOrderNumber).toBe(3262);
  });
});

describe("GET /orders", () => {
  it("lists order summaries newest first with the page", async () => {
    const { app } = await setup();
    await postOrder(app, body);
    await postOrder(app, body);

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
          sellerName: "Ana Pérez",
        },
      ],
    });
  });

  it("answers 400 for a limit above 200", async () => {
    const { app } = await setup();

    const response = await request(app).get("/orders").query({ limit: "201" });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([expect.objectContaining({ path: "limit" })]);
  });
});

describe("GET /orders/:id", () => {
  it("returns the full order", async () => {
    const { app } = await setup();
    const created = await postOrder(app, body);

    const response = await request(app).get(`/orders/${created.body.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(created.body);
  });

  it("answers 404 for a missing order", async () => {
    const { app } = await setup();

    const response = await request(app).get("/orders/999");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Order 999 not found" },
    });
  });

  it("answers 400 for a non-integer id", async () => {
    const { app } = await setup();

    const response = await request(app).get("/orders/abc");

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      details: [expect.objectContaining({ path: "id" })],
    });
  });
});

describe("orders record the seller", () => {
  it("snapshots the logged-in user as the seller, in the detail and the list", async () => {
    const { app } = await setup();

    const created = await postOrder(app, body);

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ createdByUserId: 1, sellerName: "Ana Pérez" });
    const list = await request(app).get("/orders");
    expect(list.body.orders[0]).toMatchObject({ sellerName: "Ana Pérez" });
  });

  it("creates no order without a session", async () => {
    const orders = new InMemoryOrderRepository();
    const app = createApp(createTestDependencies({ orders }));

    const response = await request(app)
      .post("/orders")
      .set("Idempotency-Key", randomUUID())
      .send(body);

    expect(response.status).toBe(401);
    expect(orders.state.orders).toHaveLength(0);
  });
});
