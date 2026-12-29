/**
 * Pricing rules for wholesale orders. All amounts are integer cents; no floating point math is
 * used for money.
 *
 * The wholesale list price already includes a cash surcharge (10% by default). Orders in `CASH`
 * price mode pay `list / (1 + surcharge)` rounded half-up to whole pesos (a multiple of 100
 * cents); orders in `LIST` price mode pay the list price unchanged.
 */

/** How an order is priced: `LIST` pays the list price, `CASH` removes the surcharge. */
export type PriceMode = "LIST" | "CASH";

export const PRICE_MODES: ReadonlyArray<PriceMode> = ["LIST", "CASH"];

/** Default surcharge included in list prices, in basis points (1000 bps = 10%). */
export const DEFAULT_CASH_SURCHARGE_BPS = 1000;

const BPS_SCALE = 10_000;
const CENTS_PER_PESO = 100;

/** Raised when a pricing input is not a valid amount, quantity, surcharge or mode. */
export class PricingError extends Error {
  override readonly name = "PricingError";
}

export interface PricedLineInput {
  readonly listUnitPriceCents: number;
  readonly quantity: number;
}

export type PricedLine<T extends PricedLineInput> = T & {
  readonly unitPriceCents: number;
  readonly lineTotalCents: number;
};

export interface OrderTotal<T extends PricedLineInput> {
  readonly lines: ReadonlyArray<PricedLine<T>>;
  readonly totalCents: number;
}

/**
 * Unit price (cents) to charge for a product given its list price and the order price mode.
 *
 * Cash rounding: `pesos = listCents * 10000 / ((10000 + surchargeBps) * 100)`, rounded half-up to
 * an integer, then converted back to cents. Half-up is computed with integers as
 * `floor((2 * numerator + denominator) / (2 * denominator))`, so there is no float drift.
 */
export function unitPrice(
  listCents: number,
  priceMode: PriceMode,
  surchargeBps: number = DEFAULT_CASH_SURCHARGE_BPS,
): number {
  assertCents(listCents, "listCents");
  assertNonNegativeInteger(surchargeBps, "surchargeBps");

  switch (priceMode) {
    case "LIST":
      return listCents;
    case "CASH": {
      const numerator = listCents * BPS_SCALE;
      const denominator = (BPS_SCALE + surchargeBps) * CENTS_PER_PESO;
      assertSafe(numerator * 2 + denominator, "listCents");
      const pesos = Math.floor((numerator * 2 + denominator) / (denominator * 2));
      return pesos * CENTS_PER_PESO;
    }
    default:
      throw new PricingError(`Unknown price mode: ${String(priceMode)}`);
  }
}

/** Total (cents) of a line: unit price times a positive integer quantity. */
export function lineTotal(unitPriceCents: number, quantity: number): number {
  assertCents(unitPriceCents, "unitPriceCents");
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new PricingError(`quantity must be a positive integer, got ${quantity}`);
  }
  const total = unitPriceCents * quantity;
  assertSafe(total, "lineTotal");
  return total;
}

/** Prices every line of an order and sums the order total, all in cents. */
export function orderTotal<T extends PricedLineInput>(
  lines: ReadonlyArray<T>,
  priceMode: PriceMode,
  surchargeBps: number = DEFAULT_CASH_SURCHARGE_BPS,
): OrderTotal<T> {
  const pricedLines = lines.map((line): PricedLine<T> => {
    const unitPriceCents = unitPrice(line.listUnitPriceCents, priceMode, surchargeBps);
    return { ...line, unitPriceCents, lineTotalCents: lineTotal(unitPriceCents, line.quantity) };
  });
  const totalCents = pricedLines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  assertSafe(totalCents, "totalCents");
  return { lines: pricedLines, totalCents };
}

function assertCents(value: number, name: string): void {
  assertNonNegativeInteger(value, name, " amount of cents");
}

function assertNonNegativeInteger(value: number, name: string, unit = ""): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new PricingError(`${name} must be a non-negative integer${unit}, got ${value}`);
  }
}

function assertSafe(value: number, name: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new PricingError(`${name} exceeds the safe integer range`);
  }
}
