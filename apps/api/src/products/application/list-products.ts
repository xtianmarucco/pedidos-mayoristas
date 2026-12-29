import { BusinessRuleError } from "../../common/errors.js";
import type { ProductCatalog } from "../domain/product.js";
import type { ProductCatalogRepository } from "./product-catalog-repository.js";

/** Lists the products available for orders with the prices of the active price list. */
export class ListProducts {
  constructor(private readonly catalog: ProductCatalogRepository) {}

  async execute(): Promise<ProductCatalog> {
    const priceList = await this.catalog.findActivePriceList();
    if (!priceList) {
      throw new BusinessRuleError("NO_ACTIVE_PRICE_LIST", "There is no active price list");
    }
    return { priceList, products: await this.catalog.listProducts(priceList.id) };
  }
}
