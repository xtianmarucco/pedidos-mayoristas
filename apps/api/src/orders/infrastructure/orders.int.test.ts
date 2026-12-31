import { randomUUID } from "node:crypto";
import type { RequestListener } from "node:http";

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import { Argon2PasswordHasher } from "../../auth/infrastructure/argon2-password-hasher.js";
import { createPrismaDependencies } from "../../composition.js";
import { createPrismaClient } from "../../db/client.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { logIn, withSessionCookie } from "../../test-support/session.js";

const databaseUrl = process.env["DATABASE_URL"];

/** Receipt 3260: article code and quantity per line, in receipt order. */
const RECEIPT_3260_ITEMS: ReadonlyArray<readonly [code: string, quantity: number]> = [
  ["9206", 1],
  ["32", 1],
  ["16", 2],
  ["18", 2],
  ["9230", 3],
  ["9231", 2],
  ["7938", 2],
  ["76", 5],
  ["74", 5],
  ["90", 4],
  ["88", 8],
  ["201", 3],
  ["87", 3],
  ["552", 2],
  ["7695", 2],
  ["9072", 3],
  ["9328", 1],
];

/**
 * Order endpoints against the seeded database (`pnpm db:seed`). Every order created here is
 * deleted by id afterwards and the business profile counter is restored to its value before the
 * suite, so the suite can run against a development database (not concurrently with real use).
 */
describe.skipIf(!databaseUrl)("orders (seeded database)", () => {
  let prisma: PrismaClient;
  /** The app with the fixture seller signed in on every request. */
  let app: RequestListener;
  let sellerId: number;
  let initialNextOrderNumber: number | undefined;
  const createdOrderIds = new Set<number>();
  /** Fixture seller (every route needs a session), deleted after its orders (orders restrict deleting their seller). */
  const sellerEmail = `seller-${randomUUID()}@test.invalid`;

  let customerId: number;
  let currentAccountId: number;
  let items: Array<{ productId: number; quantity: number }>;

  beforeAll(async () => {
    prisma = createPrismaClient(databaseUrl ?? "");
    sellerId = (
      await prisma.user.create({
        data: {
          email: sellerEmail,
          name: "Ana Pérez",
          role: "SELLER",
          mustChangePassword: false,
          passwordHash: await new Argon2PasswordHasher().hash("seller-password"),
        },
      })
    ).id;
    const unauthenticated = createApp(createPrismaDependencies(prisma));
    app = withSessionCookie(
      unauthenticated,
      await logIn(unauthenticated, sellerEmail, "seller-password"),
    );
    initialNextOrderNumber = (
      await prisma.businessProfile.findUniqueOrThrow({
        where: { id: 1 },
        select: { nextOrderNumber: true },
      })
    ).nextOrderNumber;

    customerId = (
      await prisma.customer.findFirstOrThrow({
        where: { name: "KIOSCO ONE", address: "AV 9 DE JULIO 3405" },
        select: { id: true },
      })
    ).id;
    currentAccountId = (
      await prisma.paymentMethod.findUniqueOrThrow({
        where: { code: "CURRENT_ACCOUNT" },
        select: { id: true },
      })
    ).id;
    const products = await prisma.product.findMany({
      where: { code: { in: RECEIPT_3260_ITEMS.map(([code]) => code) } },
      select: { id: true, code: true },
    });
    const idByCode = new Map(products.map(({ id, code }) => [code, id]));
    items = RECEIPT_3260_ITEMS.map(([code, quantity]) => {
      const productId = idByCode.get(code);
      if (productId === undefined) throw new Error(`Seeded product ${code} not found`);
      return { productId, quantity };
    });
  });

  // Deletes only orders this suite created (explicit id list, never an undefined filter) and
  // restores the order counter only when it was read and nobody else took a number meanwhile (the
  // suite can run while someone creates real orders through the running app): rewinding past such
  // an order would hand its number out again.
  afterAll(async () => {
    if (!prisma) return;
    try {
      if (createdOrderIds.size > 0) {
        await prisma.order.deleteMany({ where: { id: { in: [...createdOrderIds] } } });
      }
      await prisma.user.deleteMany({ where: { email: sellerEmail } });
      if (initialNextOrderNumber !== undefined) {
        const numberedMeanwhile = await prisma.order.count({
          where: { number: { gte: initialNextOrderNumber } },
        });
        if (numberedMeanwhile === 0) {
          await prisma.businessProfile.update({
            where: { id: 1 },
            data: { nextOrderNumber: initialNextOrderNumber },
          });
        } else {
          console.warn(
            `Order counter not restored to ${initialNextOrderNumber}: ${numberedMeanwhile} other order(s) were numbered during the run`,
          );
        }
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  /** `POST /orders` with an idempotency key (a fresh one unless given); records created ids. */
  async function postOrder(body: object, idempotencyKey: string = randomUUID()) {
    const response = await request(app)
      .post("/orders")
      .set("Idempotency-Key", idempotencyKey)
      .send(body);
    if (response.status === 200 || response.status === 201) {
      createdOrderIds.add(response.body.id as number);
    }
    return response;
  }

  async function nextOrderNumber(): Promise<number> {
    const profile = await prisma.businessProfile.findUniqueOrThrow({
      where: { id: 1 },
      select: { nextOrderNumber: true },
    });
    return profile.nextOrderNumber;
  }

  it("prices receipt 3260 with the manual CASH override at $432.900", async () => {
    const response = await postOrder({
      customerId,
      paymentMethodId: currentAccountId,
      priceMode: "CASH",
      items,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      number: initialNextOrderNumber,
      customerName: "KIOSCO ONE",
      customerAddress: "AV 9 DE JULIO 3405",
      localityName: "Resistencia",
      postalCode: "3503",
      paymentMethod: { code: "CURRENT_ACCOUNT" },
      priceMode: "CASH",
      totalCents: 43_290_000,
    });
    expect(response.body.items).toHaveLength(17);
    expect(response.body.items[0]).toMatchObject({
      productCode: "9206",
      productName: "ALFAJOR SECRETO X 6 UNIDADES",
      quantity: 1,
      listUnitPriceCents: 1_232_000,
      unitPriceCents: 1_120_000,
      lineTotalCents: 1_120_000,
    });
    expect(response.body.items.map((item: { productCode: string }) => item.productCode)).toEqual(
      RECEIPT_3260_ITEMS.map(([code]) => code),
    );

    const fetched = await request(app).get(`/orders/${response.body.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body).toEqual(response.body);
  });

  it("prices the same order with the payment method default (LIST) at $476.190", async () => {
    const response = await postOrder({ customerId, paymentMethodId: currentAccountId, items });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ priceMode: "LIST", totalCents: 47_619_000 });
  });

  it("lists the newest orders first", async () => {
    const response = await request(app).get("/orders").query({ limit: "2" });

    expect(response.status).toBe(200);
    expect(response.body.orders.map((order: { id: number }) => order.id)).toEqual(
      [...createdOrderIds].reverse().slice(0, 2),
    );
  });

  it("rejects a product without wholesale price and keeps the counter", async () => {
    const unpriced = await prisma.priceListItem.findFirstOrThrow({
      where: { wholesalePriceCents: null, priceList: { isActive: true } },
      select: { productId: true },
    });
    const before = await prisma.businessProfile.findUniqueOrThrow({ where: { id: 1 } });

    const response = await postOrder({
      customerId,
      paymentMethodId: currentAccountId,
      items: [{ productId: unpriced.productId, quantity: 1 }],
    });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("PRODUCT_WITHOUT_PRICE");
    const after = await prisma.businessProfile.findUniqueOrThrow({ where: { id: 1 } });
    expect(after.nextOrderNumber).toBe(before.nextOrderNumber);
  });

  it("assigns distinct consecutive numbers to concurrent orders", async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        postOrder({ customerId, paymentMethodId: currentAccountId, items: items.slice(0, 2) }),
      ),
    );

    expect(responses.map((response) => response.status)).toEqual(Array(10).fill(201));
    const numbers = responses
      .map((response) => response.body.number as number)
      .sort((a, b) => a - b);
    const first = numbers[0] ?? 0;
    expect(numbers).toEqual(Array.from({ length: 10 }, (_, index) => first + index));
    expect(new Set(numbers).size).toBe(10);
  });

  describe("idempotency", () => {
    const smallOrder = () => ({
      customerId,
      paymentMethodId: currentAccountId,
      items: items.slice(0, 2),
    });

    it("replays a sequential retry without creating or numbering a second order", async () => {
      const key = randomUUID();
      const before = await nextOrderNumber();

      const created = await postOrder(smallOrder(), key);
      const retry = await postOrder(smallOrder(), key);

      expect(created.status).toBe(201);
      expect(retry.status).toBe(200);
      expect(retry.headers["idempotent-replayed"]).toBe("true");
      expect(retry.body).toEqual(created.body);
      expect(await prisma.order.count({ where: { idempotencyKey: key } })).toBe(1);
      expect(await nextOrderNumber()).toBe(before + 1);
    });

    it("rejects the key with another payload and keeps the counter", async () => {
      const key = randomUUID();
      await postOrder(smallOrder(), key);
      const before = await nextOrderNumber();

      const response = await postOrder({ ...smallOrder(), priceMode: "CASH" }, key);

      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
      expect(await prisma.order.count({ where: { idempotencyKey: key } })).toBe(1);
      expect(await nextOrderNumber()).toBe(before);
    });

    it("creates exactly one order for concurrent requests with the same key", async () => {
      const key = randomUUID();
      const before = await nextOrderNumber();

      const responses = await Promise.all(
        Array.from({ length: 5 }, () => postOrder(smallOrder(), key)),
      );

      const statuses = responses.map((response) => response.status).sort();
      expect(statuses).toEqual([200, 200, 200, 200, 201]);
      const ids = new Set(responses.map((response) => response.body.id as number));
      const numbers = new Set(responses.map((response) => response.body.number as number));
      expect(ids.size).toBe(1);
      expect([...numbers]).toEqual([before]);
      expect(await prisma.order.count({ where: { idempotencyKey: key } })).toBe(1);
      expect(await nextOrderNumber()).toBe(before + 1);
    });
  });

  it("records the logged-in seller on the order", async () => {
    const response = await request(app)
      .post("/orders")
      .set("Idempotency-Key", randomUUID())
      .send({ customerId, paymentMethodId: currentAccountId, items: items.slice(0, 1) });
    if (response.status === 201) createdOrderIds.add(response.body.id as number);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ createdByUserId: sellerId, sellerName: "Ana Pérez" });
    const detail = await request(app).get(`/orders/${response.body.id}`);
    expect(detail.body).toMatchObject({ createdByUserId: sellerId, sellerName: "Ana Pérez" });
  });
});
