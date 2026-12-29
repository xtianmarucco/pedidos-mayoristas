import { productCatalogResponseSchema, type ProductCatalogResponse } from "@pedidos/shared";

import { apiRequest } from "../../shared/api/client";

/** `GET /products`: non-archived products priced with the active price list. */
export function fetchProductCatalog(signal?: AbortSignal): Promise<ProductCatalogResponse> {
  return apiRequest("/products", productCatalogResponseSchema, signal ? { signal } : {});
}
