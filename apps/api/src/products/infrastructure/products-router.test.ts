import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import {
  createTestDependencies,
  InMemoryProductCatalogRepository,
} from "../../test-support/in-memory.js";
import { signedIn } from "../../test-support/session.js";
import type { CatalogProduct, PriceList } from "../domain/product.js";

const priceList: PriceList = {
  id: 3,
  name: "Mayorista Diciembre 2026",
  validFrom: new Date("2026-12-01T00:00:00.000Z"),
};
const pote: CatalogProduct = {
  id: 10,
  code: "74",
  name: "POTE FAMILIAR X 3 LTS. - N2",
  category: { id: 1, name: "Potes" },
  wholesalePriceCents: 1_419_000,
  retailPriceCents: 2_000_000,
};
const unitItem: CatalogProduct = {
  id: 11,
  code: null,
  name: "CUCURUCHO",
  category: { id: 2, name: "Unidades" },
  wholesalePriceCents: null,
  retailPriceCents: 150_000,
};

describe("GET /products", () => {
  it("lists products with the active price list", async () => {
    const products = new InMemoryProductCatalogRepository(priceList, [pote, unitItem]);

    const deps = createTestDependencies({ products });
    const app = await signedIn(createApp(deps), deps.auth);

    const response = await request(app).get("/products");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      priceList: { id: 3, name: "Mayorista Diciembre 2026", validFrom: "2026-12-01T00:00:00.000Z" },
      products: [pote, unitItem],
    });
  });

  it("answers 422 when there is no active price list", async () => {
    const products = new InMemoryProductCatalogRepository(null, [pote]);

    const deps = createTestDependencies({ products });
    const app = await signedIn(createApp(deps), deps.auth);

    const response = await request(app).get("/products");

    expect(response.status).toBe(422);
    expect(response.body).toEqual({
      error: { code: "NO_ACTIVE_PRICE_LIST", message: "There is no active price list" },
    });
  });
});
