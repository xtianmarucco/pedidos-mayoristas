export interface PriceList {
  readonly id: number;
  readonly name: string;
  readonly validFrom: Date;
}

/** A non-archived product with its prices in a price list (null when the list has none). */
export interface CatalogProduct {
  readonly id: number;
  readonly code: string | null;
  readonly name: string;
  readonly category: { readonly id: number; readonly name: string };
  readonly wholesalePriceCents: number | null;
  readonly retailPriceCents: number | null;
}

export interface ProductCatalog {
  readonly priceList: PriceList;
  readonly products: ReadonlyArray<CatalogProduct>;
}
