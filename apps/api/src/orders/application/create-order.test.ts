import { randomUUID } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { BusinessRuleError } from "../../common/errors.js";
import {
  CASH_PAYMENT_METHOD,
  CURRENT_ACCOUNT_PAYMENT_METHOD,
  InMemoryOrderRepository,
} from "../../test-support/in-memory.js";
import type { OrderCustomer, OrderProduct } from "./order-repository.js";
import { CreateOrder, type CreateOrderInput } from "./create-order.js";
import { createOrderRequestHash } from "./create-order-request-hash.js";

const kiosco: OrderCustomer = {
  id: 7,
  name: "KIOSCO ONE",
  address: "AV 9 DE JULIO 3405",
  localityName: "Resistencia",
  postalCode: "3503",
  archived: false,
};
const archivedCustomer: OrderCustomer = { ...kiosco, id: 8, archived: true };

// List prices from receipt 3260: cash = round(list / 1.10) to whole pesos.
const alfajor: OrderProduct = {
  id: 1,
  code: "9206",
  name: "ALFAJOR SECRETO X 6 UNIDADES",
  archived: false,
  wholesalePriceCents: 1_232_000, // cash 1_120_000
};
const pote: OrderProduct = {
  id: 2,
  code: "74",
  name: "POTE FAMILIAR X 3 LTS. - N2",
  archived: false,
  wholesalePriceCents: 1_419_000, // cash 1_290_000
};
const unpriced: OrderProduct = {
  id: 3,
  code: null,
  name: "CUCURUCHO",
  archived: false,
  wholesalePriceCents: null,
};
const archivedProduct: OrderProduct = { ...pote, id: 4, code: "75", archived: true };

function setup() {
  const orders = new InMemoryOrderRepository({
    customers: [kiosco, archivedCustomer],
    activePriceListId: 3,
    products: [alfajor, pote, unpriced, archivedProduct],
    nextOrderNumber: 3261,
  });
  const createOrder = new CreateOrder(orders);
  /** Creates with a fresh idempotency key and returns the order. */
  const create = async (input: CreateOrderInput) =>
    (await createOrder.execute(input, randomUUID())).order;
  return { orders, createOrder, create };
}

const baseInput: CreateOrderInput = {
  customerId: kiosco.id,
  paymentMethodId: CURRENT_ACCOUNT_PAYMENT_METHOD.id,
  items: [
    { productId: pote.id, quantity: 5 },
    { productId: alfajor.id, quantity: 1 },
  ],
};

async function expectRule(promise: Promise<unknown>, code: string): Promise<void> {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(BusinessRuleError);
  expect(error).toMatchObject({ code });
}

describe("CreateOrder", () => {
  it("uses the payment method's default price mode when none is given", async () => {
    const { create } = setup();

    const onAccount = await create(baseInput);
    const cash = await create({
      ...baseInput,
      paymentMethodId: CASH_PAYMENT_METHOD.id,
    });

    expect(onAccount).toMatchObject({ priceMode: "LIST", totalCents: 5 * 1_419_000 + 1_232_000 });
    expect(cash).toMatchObject({ priceMode: "CASH", totalCents: 5 * 1_290_000 + 1_120_000 });
  });

  it("applies a manual CASH price mode on a CURRENT_ACCOUNT order", async () => {
    const { create } = setup();

    const order = await create({ ...baseInput, priceMode: "CASH" });

    expect(order.priceMode).toBe("CASH");
    expect(order.paymentMethod).toEqual({
      id: CURRENT_ACCOUNT_PAYMENT_METHOD.id,
      code: "CURRENT_ACCOUNT",
      name: "Cuenta corriente",
    });
    expect(order.items.map(({ unitPriceCents }) => unitPriceCents)).toEqual([1_290_000, 1_120_000]);
    expect(order.totalCents).toBe(5 * 1_290_000 + 1_120_000);
  });

  it("uses the cash surcharge from the business profile", async () => {
    const { orders, create } = setup();
    orders.state.cashSurchargeBps = 0;

    const order = await create({ ...baseInput, priceMode: "CASH" });

    expect(order.totalCents).toBe(5 * 1_419_000 + 1_232_000);
  });

  it("snapshots customer and product data and keeps the request order", async () => {
    const { create } = setup();

    const order = await create({ ...baseInput, observation: "  Deliver Monday " });

    expect(order).toMatchObject({
      number: 3261,
      customerId: kiosco.id,
      customerName: "KIOSCO ONE",
      customerAddress: "AV 9 DE JULIO 3405",
      localityName: "Resistencia",
      postalCode: "3503",
      priceListId: 3,
      observation: "Deliver Monday",
    });
    expect(order.items).toEqual([
      {
        id: 1,
        productId: pote.id,
        productCode: "74",
        productName: "POTE FAMILIAR X 3 LTS. - N2",
        quantity: 5,
        listUnitPriceCents: 1_419_000,
        unitPriceCents: 1_419_000,
        lineTotalCents: 7_095_000,
      },
      {
        id: 2,
        productId: alfajor.id,
        productCode: "9206",
        productName: "ALFAJOR SECRETO X 6 UNIDADES",
        quantity: 1,
        listUnitPriceCents: 1_232_000,
        unitPriceCents: 1_232_000,
        lineTotalCents: 1_232_000,
      },
    ]);
  });

  it("assigns consecutive order numbers", async () => {
    const { orders, create } = setup();

    const first = await create(baseInput);
    const second = await create(baseInput);

    expect([first.number, second.number]).toEqual([3261, 3262]);
    expect(orders.state.nextOrderNumber).toBe(3263);
  });

  it("stores a blank observation as null", async () => {
    const { create } = setup();

    const order = await create({ ...baseInput, observation: "   " });

    expect(order.observation).toBeNull();
  });

  it("rejects a product without a wholesale price and keeps the order number", async () => {
    const { orders, create } = setup();

    await expectRule(
      create({ ...baseInput, items: [{ productId: unpriced.id, quantity: 1 }] }),
      "PRODUCT_WITHOUT_PRICE",
    );
    expect(orders.state.orders).toHaveLength(0);
    expect(orders.state.nextOrderNumber).toBe(3261);
  });

  it("rejects duplicate products", async () => {
    const { create } = setup();

    await expectRule(
      create({
        ...baseInput,
        items: [
          { productId: pote.id, quantity: 1 },
          { productId: pote.id, quantity: 2 },
        ],
      }),
      "DUPLICATE_PRODUCT",
    );
  });

  it("rejects an order without items", async () => {
    const { create } = setup();

    await expectRule(create({ ...baseInput, items: [] }), "EMPTY_ORDER");
  });

  it.each([
    ["an unknown product", 999],
    ["an archived product", archivedProduct.id],
  ])("rejects %s", async (_label, productId) => {
    const { create } = setup();

    const error = await create({ ...baseInput, items: [{ productId, quantity: 1 }] }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toMatchObject({
      code: "PRODUCT_UNAVAILABLE",
      details: { productIds: [productId] },
    });
  });

  it.each([
    ["an unknown customer", 999],
    ["an archived customer", archivedCustomer.id],
  ])("rejects %s", async (_label, customerId) => {
    const { create } = setup();

    await expectRule(create({ ...baseInput, customerId }), "CUSTOMER_UNAVAILABLE");
  });

  it("rejects an unknown payment method", async () => {
    const { create } = setup();

    await expectRule(create({ ...baseInput, paymentMethodId: 999 }), "PAYMENT_METHOD_NOT_FOUND");
  });

  it("rejects orders when there is no active price list", async () => {
    const { orders, create } = setup();
    orders.state.activePriceListId = null;

    await expectRule(create(baseInput), "NO_ACTIVE_PRICE_LIST");
  });

  it("rejects a total beyond the storable range", async () => {
    const { create } = setup();

    await expectRule(
      create({ ...baseInput, items: [{ productId: pote.id, quantity: 10_000 }] }),
      "ORDER_TOTAL_TOO_LARGE",
    );
  });
});

describe("CreateOrder idempotency", () => {
  const key = "6f1c2a7e-3b4d-4c5e-8f60-718293a4b5c6";

  it("creates the order on a new key and stores the key", async () => {
    const { orders, createOrder } = setup();

    const result = await createOrder.execute(baseInput, key);

    expect(result.replayed).toBe(false);
    expect(result.order.number).toBe(3261);
    expect(await orders.findByIdempotencyKey(key)).toMatchObject({
      order: { id: result.order.id },
      requestHash: createOrderRequestHash(baseInput),
    });
  });

  it("replays the stored order for the same key and payload without reserving a number", async () => {
    const { orders, createOrder } = setup();
    const first = await createOrder.execute(baseInput, key);

    const retry = await createOrder.execute(baseInput, key);

    expect(retry).toEqual({ order: first.order, replayed: true });
    expect(orders.state.orders).toHaveLength(1);
    expect(orders.state.nextOrderNumber).toBe(3262);
  });

  it("rejects a key reused with a different payload and creates nothing", async () => {
    const { orders, createOrder } = setup();
    await createOrder.execute(baseInput, key);

    await expectRule(
      createOrder.execute({ ...baseInput, observation: "Other order" }, key),
      "IDEMPOTENCY_KEY_REUSED",
    );
    expect(orders.state.orders).toHaveLength(1);
    expect(orders.state.nextOrderNumber).toBe(3262);
  });

  it("replays the winner when a concurrent request stored the key first", async () => {
    const { orders, createOrder } = setup();
    const winner = await createOrder.execute(baseInput, key);
    // The lookup ran before the winner committed: only the unique constraint catches the race.
    vi.spyOn(orders, "findByIdempotencyKey").mockResolvedValueOnce(null);

    const loser = await createOrder.execute(baseInput, key);

    expect(loser).toEqual({ order: winner.order, replayed: true });
    expect(orders.state.orders).toHaveLength(1);
    expect(orders.state.nextOrderNumber).toBe(3262);
  });

  it("rejects a racing request with a different payload", async () => {
    const { orders, createOrder } = setup();
    await createOrder.execute(baseInput, key);
    vi.spyOn(orders, "findByIdempotencyKey").mockResolvedValueOnce(null);

    await expectRule(
      createOrder.execute({ ...baseInput, priceMode: "CASH" }, key),
      "IDEMPOTENCY_KEY_REUSED",
    );
    expect(orders.state.nextOrderNumber).toBe(3262);
  });
});

describe("createOrderRequestHash", () => {
  it("ignores property order and observation whitespace", () => {
    const reordered: CreateOrderInput = {
      items: baseInput.items,
      observation: "   ",
      paymentMethodId: baseInput.paymentMethodId,
      customerId: baseInput.customerId,
    };

    expect(createOrderRequestHash(reordered)).toBe(createOrderRequestHash(baseInput));
    expect(createOrderRequestHash(baseInput)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("changes with the item order, which is the receipt line order", () => {
    const swapped = { ...baseInput, items: [...baseInput.items].reverse() };

    expect(createOrderRequestHash(swapped)).not.toBe(createOrderRequestHash(baseInput));
  });

  it.each<[string, Partial<CreateOrderInput>]>([
    ["customer", { customerId: 99 }],
    ["payment method", { paymentMethodId: 99 }],
    ["price mode", { priceMode: "CASH" }],
    ["observation", { observation: "Deliver Monday" }],
    ["quantity", { items: [{ productId: pote.id, quantity: 6 }, baseInput.items[1]!] }],
  ])("changes with the %s", (_label, change) => {
    expect(createOrderRequestHash({ ...baseInput, ...change })).not.toBe(
      createOrderRequestHash(baseInput),
    );
  });
});

describe("CreateOrder seller", () => {
  it("stores the seller id and a snapshot of the seller name", async () => {
    const { createOrder } = setup();

    const { order } = await createOrder.execute(baseInput, randomUUID(), { id: 9, name: "Ana" });

    expect(order).toMatchObject({ createdByUserId: 9, sellerName: "Ana" });
  });

  it("stores no seller when the order is created without a session", async () => {
    const { create } = setup();

    expect(await create(baseInput)).toMatchObject({ createdByUserId: null, sellerName: null });
  });
});
