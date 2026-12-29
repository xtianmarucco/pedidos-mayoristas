import type { CatalogProduct, PriceList } from "../domain/product.js";

export interface ProductCatalogRepository {
  /** The active price list (the most recent one if several are active), or null. */
  findActivePriceList(): Promise<PriceList | null>;
  /** Non-archived products priced with `priceListId`, ordered by category then product order. */
  listProducts(priceListId: number): Promise<CatalogProduct[]>;
}
