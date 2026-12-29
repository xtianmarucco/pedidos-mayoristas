import { orderTotal } from "@pedidos/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPrismaClient } from "../../src/db/client.js";
import type { PrismaClient } from "../../src/generated/prisma/client.js";
import { loadSeedData, seedDatabase, type SeedData } from "./seed-database.js";

const databaseUrl = process.env["DATABASE_URL"];

/** Lines of receipt 3260 (article code, quantity), the reference wholesale order. */
const RECEIPT_3260 = [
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
] as const;

/**
 * Runs the seed twice against the database (`DATABASE_URL`). The seed is idempotent, so it is
 * safe on a development database; the test only restores what it changes itself.
 */
describe.skipIf(!databaseUrl)("database seed", () => {
  let prisma: PrismaClient;
  let data: SeedData;
  let profileExistedBefore: boolean;

  beforeAll(async () => {
    prisma = createPrismaClient(databaseUrl ?? "");
    data = await loadSeedData();
    profileExistedBefore = (await prisma.businessProfile.count()) > 0;
    await seedDatabase(prisma, data);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  function countSeededCustomers() {
    return prisma.customer.count({
      where: {
        OR: data.customers.map(({ name, address }) => ({ name, address })),
      },
    });
  }

  it("is idempotent: a second run creates no duplicates", async () => {
    const before = {
      customers: await prisma.customer.count(),
      products: await prisma.product.count(),
      items: await prisma.priceListItem.count(),
      localities: await prisma.locality.count(),
    };
    expect(await countSeededCustomers()).toBe(data.customers.length);

    await seedDatabase(prisma, data);

    expect(await countSeededCustomers()).toBe(data.customers.length);
    expect({
      customers: await prisma.customer.count(),
      products: await prisma.product.count(),
      items: await prisma.priceListItem.count(),
      localities: await prisma.locality.count(),
    }).toEqual(before);
  });

  it("assigns every seeded customer a locality, including Margarita Belén", async () => {
    const customer = await prisma.customer.findFirstOrThrow({
      where: { name: "FRANCISCO WAISBLATT", address: "DOMINGO TOMASSI 250" },
      include: { locality: true },
    });

    expect(customer.locality?.name).toBe("Margarita Belén");
    expect(data.customers.filter((row) => row.localityCode === null)).toEqual([]);
  });

  it("leaves exactly one active price list, the December 2026 one", async () => {
    const active = await prisma.priceList.findMany({ where: { isActive: true } });

    expect(active.map((list) => list.name)).toEqual(["Mayorista Diciembre 2026"]);
    expect(await prisma.priceListItem.count({ where: { priceListId: active[0]?.id ?? -1 } })).toBe(
      data.priceList.length,
    );
  });

  it("creates the business profile with id 1 and never resets its order number", async () => {
    const profile = await prisma.businessProfile.findUniqueOrThrow({ where: { id: 1 } });
    expect(profile.name).toBe("GRIDO BARRANQUERAS");
    if (!profileExistedBefore) expect(profile.nextOrderNumber).toBe(3261);

    const moved = profile.nextOrderNumber + 5;
    await prisma.businessProfile.update({ where: { id: 1 }, data: { nextOrderNumber: moved } });
    try {
      await seedDatabase(prisma, data);
      const reseeded = await prisma.businessProfile.findUniqueOrThrow({ where: { id: 1 } });
      expect(reseeded.nextOrderNumber).toBe(moved);
    } finally {
      await prisma.businessProfile.update({
        where: { id: 1 },
        data: { nextOrderNumber: profile.nextOrderNumber },
      });
    }
  });

  it("prices receipt 3260 at $432.900 cash and $476.190 list", async () => {
    const products = await prisma.product.findMany({
      where: { code: { in: RECEIPT_3260.map(([code]) => code) } },
      include: { priceListItems: { where: { priceList: { isActive: true } } } },
    });
    const lines = RECEIPT_3260.map(([code, quantity]) => {
      const cents = products.find((product) => product.code === code)?.priceListItems[0]
        ?.wholesalePriceCents;
      if (cents == null) throw new Error(`No wholesale price for article ${code}`);
      return { listUnitPriceCents: cents, quantity };
    });

    expect(orderTotal(lines, "CASH").totalCents).toBe(43_290_000);
    expect(orderTotal(lines, "LIST").totalCents).toBe(47_619_000);
  });
});
