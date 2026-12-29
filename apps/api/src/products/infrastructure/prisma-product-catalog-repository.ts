import type { PrismaClient } from "../../generated/prisma/client.js";
import type { ProductCatalogRepository } from "../application/product-catalog-repository.js";
import type { CatalogProduct, PriceList } from "../domain/product.js";

export class PrismaProductCatalogRepository implements ProductCatalogRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findActivePriceList(): Promise<PriceList | null> {
    return this.prisma.priceList.findFirst({
      where: { isActive: true },
      orderBy: [{ validFrom: "desc" }, { id: "desc" }],
      select: { id: true, name: true, validFrom: true },
    });
  }

  async listProducts(priceListId: number): Promise<CatalogProduct[]> {
    const products = await this.prisma.product.findMany({
      where: { archivedAt: null },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }, { id: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        category: { select: { id: true, name: true } },
        priceListItems: {
          where: { priceListId },
          select: { wholesalePriceCents: true, retailPriceCents: true },
        },
      },
    });
    return products.map(({ priceListItems, ...product }) => ({
      ...product,
      wholesalePriceCents: priceListItems[0]?.wholesalePriceCents ?? null,
      retailPriceCents: priceListItems[0]?.retailPriceCents ?? null,
    }));
  }
}
