import type { RequestListener } from "node:http";

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "./app.js";
import { createPrismaDependencies } from "./composition.js";
import { createPrismaClient } from "./db/client.js";
import type { PrismaClient } from "./generated/prisma/client.js";
import { FakePasswordHasher, InMemoryUserStore } from "./test-support/in-memory.js";
import { signedIn } from "./test-support/session.js";

const databaseUrl = process.env["DATABASE_URL"];

/**
 * Read endpoints against the seeded database (`pnpm db:seed`). Read-only: creates no rows (the
 * session every route needs comes from an in-memory user store).
 */
describe.skipIf(!databaseUrl)("read endpoints (seeded database)", () => {
  let prisma: PrismaClient;
  let app: RequestListener;

  beforeAll(async () => {
    prisma = createPrismaClient(databaseUrl ?? "");
    const users = new InMemoryUserStore();
    const deps = {
      ...createPrismaDependencies(prisma),
      auth: users,
      users,
      passwordHasher: new FakePasswordHasher(),
    };
    app = await signedIn(createApp(deps), users);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("searches customers case-insensitively by name, ordered by name, with locality", async () => {
    const response = await request(app).get("/customers").query({ q: "kiosco one" });

    expect(response.status).toBe(200);
    const customers = response.body.customers as Array<{
      name: string;
      address: string | null;
      locality: { name: string; postalCode: string | null } | null;
    }>;
    expect(customers).toHaveLength(12);
    expect(new Set(customers.map((customer) => customer.name))).toEqual(new Set(["KIOSCO ONE"]));
    expect(customers.find((customer) => customer.address === "AV 9 DE JULIO 3405")).toMatchObject({
      locality: { name: "Resistencia", postalCode: "3503" },
    });
  });

  it("searches customers by address and caps the unfiltered list at 50", async () => {
    const byAddress = await request(app).get("/customers").query({ q: "9 de julio 3405" });
    const all = await request(app).get("/customers");

    expect(byAddress.body.customers).toEqual([
      expect.objectContaining({ name: "KIOSCO ONE", address: "AV 9 DE JULIO 3405" }),
    ]);
    // Name ordering follows the database collation, so only the cap is asserted here.
    expect(all.body.customers).toHaveLength(50);
  });

  it("lists every seeded product priced with the active list", async () => {
    const response = await request(app).get("/products");

    expect(response.status).toBe(200);
    expect(response.body.priceList).toMatchObject({ name: "Mayorista Diciembre 2026" });
    const products = response.body.products as Array<{
      code: string | null;
      wholesalePriceCents: number | null;
    }>;
    expect(products).toHaveLength(71);
    expect(products.filter((product) => product.wholesalePriceCents === null)).toHaveLength(7);
    expect(products.find((product) => product.code === "74")).toMatchObject({
      name: "POTE FAMILIAR X 3 LTS. - N2",
      category: { name: "Potes" },
      wholesalePriceCents: 1_419_000,
      retailPriceCents: 2_000_000,
    });
  });

  it("lists payment methods in sort order", async () => {
    const response = await request(app).get("/payment-methods");

    expect(response.status).toBe(200);
    expect(response.body.paymentMethods).toEqual([
      expect.objectContaining({ code: "CASH", defaultPriceMode: "CASH" }),
      expect.objectContaining({ code: "CURRENT_ACCOUNT", defaultPriceMode: "LIST" }),
      expect.objectContaining({ code: "TRANSFER", defaultPriceMode: "LIST" }),
      expect.objectContaining({ code: "CARD", defaultPriceMode: "LIST" }),
    ]);
  });

  it("returns the business profile for the receipt header without internal settings", async () => {
    const response = await request(app).get("/business-profile");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      name: "GRIDO BARRANQUERAS",
      address: "AV CASTELLI 4140",
      logoUrl: null,
    });
  });
});
