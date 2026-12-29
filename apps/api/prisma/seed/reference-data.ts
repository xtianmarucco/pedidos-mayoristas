/**
 * Fixed reference data seeded alongside the CSV files. Business names stay in Spanish, as they are
 * printed on receipts and shown in the UI.
 */

export const BUSINESS_PROFILE = {
  // `business_profile_singleton_check` only allows id 1.
  id: 1,
  name: "GRIDO BARRANQUERAS",
  address: "AV CASTELLI 4140",
  logoUrl: null,
  cashSurchargeBps: 1000,
  /** Receipt 3260 is the last hand-made receipt; only used when the profile is first created. */
  initialNextOrderNumber: 3261,
} as const;

/**
 * Localities referenced by the customer spreadsheet. Only Resistencia's postal code is known (from
 * receipt 3260); the others stay null until they are confirmed (V2 CRUD).
 */
export const LOCALITIES = [
  { name: "Barranqueras", shortCode: "BQRAS", postalCode: null },
  { name: "Resistencia", shortCode: "RCIA", postalCode: "3503" },
  { name: "Puerto Vilelas", shortCode: "VILELAS", postalCode: null },
  { name: "Margarita Belén", shortCode: "MBELEN", postalCode: null },
] as const;

export type LocalityCode = (typeof LOCALITIES)[number]["shortCode"];

/** Product categories in price list order; `sortOrder` is the 1-based position. */
export const PRODUCT_CATEGORIES = [
  "Potes",
  "Tentación",
  "Bombones y postres",
  "Tortas",
  "Palitos",
  "Saludables",
  "Congelados",
] as const;

export const PRICE_LIST = {
  name: "Mayorista Diciembre 2026",
  validFrom: new Date("2026-12-01T00:00:00.000Z"),
  file: "price-list-2026-12.csv",
} as const;

export const PAYMENT_METHODS = [
  { code: "CASH", name: "Contado efectivo", defaultPriceMode: "CASH", sortOrder: 1 },
  { code: "CURRENT_ACCOUNT", name: "Cuenta corriente", defaultPriceMode: "LIST", sortOrder: 2 },
  { code: "TRANSFER", name: "Transferencia", defaultPriceMode: "LIST", sortOrder: 3 },
  { code: "CARD", name: "Tarjeta", defaultPriceMode: "LIST", sortOrder: 4 },
] as const;
