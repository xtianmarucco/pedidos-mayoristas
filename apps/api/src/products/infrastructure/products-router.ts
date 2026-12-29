import { Router } from "express";
import type { ProductCatalogResponse } from "@pedidos/shared";

import type { ListProducts } from "../application/list-products.js";

export function productsRouter(listProducts: ListProducts): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { priceList, products } = await listProducts.execute();
    const body: ProductCatalogResponse = {
      priceList: { ...priceList, validFrom: priceList.validFrom.toISOString() },
      products: [...products],
    };
    res.json(body);
  });

  return router;
}
