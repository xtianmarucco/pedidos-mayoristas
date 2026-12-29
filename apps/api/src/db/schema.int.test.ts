import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "../generated/prisma/client.js";
import { createPrismaClient } from "./client.js";

const databaseUrl = process.env["DATABASE_URL"];

/**
 * Database-level invariants of the initial migration. Runs only when `DATABASE_URL` is set
 * (`pnpm --filter @pedidos/api test:int`). Fixture rows use a unique suffix and are removed in
 * `afterAll`, so the suite can run against a development database.
 */
describe.skipIf(!databaseUrl)("database schema constraints", () => {
  const suffix = randomUUID();
  // Order numbers far above real receipts so fixtures never collide with real data.
  const orderNumber = 900_000_000 + Math.floor(Math.random() * 100_000_000);

  let prisma: PrismaClient;
  let customerId: number;
  let productId: number;
  let categoryId: number;
  let priceListId: number;
  let paymentMethodId: number;

  beforeAll(async () => {
    prisma = createPrismaClient(databaseUrl ?? "");
    const category = await prisma.productCategory.create({
      data: { name: `Test category ${suffix}`, sortOrder: 0 },
    });
    categoryId = category.id;
    productId = (
      await prisma.product.create({
        data: { name: `Test product ${suffix}`, categoryId, sortOrder: 0 },
      })
    ).id;
    customerId = (await prisma.customer.create({ data: { name: `Test customer ${suffix}` } })).id;
    priceListId = (
      await prisma.priceList.create({
        data: { name: `Test price list ${suffix}`, validFrom: new Date() },
      })
    ).id;
    paymentMethodId = (
      await prisma.paymentMethod.create({
        data: {
          code: `TEST_${suffix}`,
          name: "Test payment method",
          defaultPriceMode: "LIST",
          sortOrder: 0,
        },
      })
    ).id;
  });

  // Teardown filters by the per-run suffix, never by fixture IDs: if beforeAll fails midway an
  // ID stays undefined, and Prisma treats `{ id: undefined }` as no filter (deleting every row).
  afterAll(async () => {
    if (!prisma) return;
    const ownedBySuffix = { contains: suffix };
    try {
      await prisma.order.deleteMany({ where: { customerName: ownedBySuffix } });
      await prisma.priceList.deleteMany({ where: { name: ownedBySuffix } });
      await prisma.paymentMethod.deleteMany({ where: { code: ownedBySuffix } });
      await prisma.customer.deleteMany({ where: { name: ownedBySuffix } });
      await prisma.product.deleteMany({ where: { name: ownedBySuffix } });
      await prisma.productCategory.deleteMany({ where: { name: ownedBySuffix } });
    } finally {
      await prisma.$disconnect();
    }
  });

  function createOrder(number: number, quantity = 1) {
    return prisma.order.create({
      data: {
        number,
        customerId,
        priceListId,
        paymentMethodId,
        priceMode: "LIST",
        totalCents: 1000 * quantity,
        customerName: `Test customer ${suffix}`,
        items: {
          create: {
            productId,
            productName: `Test product ${suffix}`,
            quantity,
            listUnitPriceCents: 1000,
            unitPriceCents: 1000,
            lineTotalCents: 1000 * quantity,
            sortOrder: 0,
          },
        },
      },
    });
  }

  it("rejects a duplicate order number", async () => {
    await createOrder(orderNumber);

    await expect(createOrder(orderNumber)).rejects.toMatchObject({ code: "P2002" });
  });

  it("rejects an order item with quantity 0", async () => {
    await expect(createOrder(orderNumber + 1, 0)).rejects.toThrow(/order_items_quantity_check/);
    expect(await prisma.order.count({ where: { number: orderNumber + 1 } })).toBe(0);
  });

  it("rejects a duplicate product in the same price list", async () => {
    await prisma.priceListItem.create({
      data: { priceListId, productId, wholesalePriceCents: 1000 },
    });

    await expect(
      prisma.priceListItem.create({ data: { priceListId, productId, wholesalePriceCents: 2000 } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });
});
