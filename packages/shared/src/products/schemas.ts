import { z } from "zod";

export const catalogProductSchema = z.object({
  id: z.number(),
  code: z.string().nullable(),
  name: z.string(),
  category: z.object({ id: z.number(), name: z.string() }),
  /** Wholesale list price (cents) in the active price list; null when it has none. */
  wholesalePriceCents: z.number().nullable(),
  retailPriceCents: z.number().nullable(),
});

/** `GET /products`: non-archived products priced with the active price list. */
export const productCatalogResponseSchema = z.object({
  priceList: z.object({ id: z.number(), name: z.string(), validFrom: z.iso.datetime() }),
  products: z.array(catalogProductSchema),
});

export type CatalogProductResponse = z.infer<typeof catalogProductSchema>;
export type ProductCatalogResponse = z.infer<typeof productCatalogResponseSchema>;
