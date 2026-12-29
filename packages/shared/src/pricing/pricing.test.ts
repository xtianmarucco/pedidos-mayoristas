import { describe, expect, it } from "vitest";
import {
  DEFAULT_CASH_SURCHARGE_BPS,
  lineTotal,
  orderTotal,
  PricingError,
  unitPrice,
} from "./index.js";
import {
  RECEIPT_3260_CASH_TOTAL_CENTS,
  RECEIPT_3260_LINES,
  RECEIPT_3260_LIST_TOTAL_CENTS,
} from "./fixtures/receipt-3260.js";

describe("unitPrice", () => {
  it("defaults the cash surcharge to 10% (1000 bps)", () => {
    expect(DEFAULT_CASH_SURCHARGE_BPS).toBe(1000);
  });

  it("removes the 10% surcharge in CASH mode and rounds to whole pesos", () => {
    // $1.361 / 1.10 = $1.237,27 -> $1.237
    expect(unitPrice(136_100, "CASH")).toBe(123_700);
  });

  it("rounds an exact half peso up (half-up)", () => {
    // 1155 cents / 1.10 = 1050 cents = $10,50 -> $11
    expect(unitPrice(1_155, "CASH")).toBe(1_100);
  });

  it("rounds below the half peso down", () => {
    // 1154 cents / 1.10 = 1049.09 cents -> $10
    expect(unitPrice(1_154, "CASH")).toBe(1_000);
  });

  it("returns the list price unchanged in LIST mode", () => {
    expect(unitPrice(136_155, "LIST")).toBe(136_155);
  });

  it("keeps whole-peso list prices unchanged in CASH mode when the surcharge is 0", () => {
    expect(unitPrice(136_100, "CASH", 0)).toBe(136_100);
  });

  it("supports a custom surcharge in basis points", () => {
    // 20% surcharge: $1.200 / 1.20 = $1.000
    expect(unitPrice(120_000, "CASH", 2000)).toBe(100_000);
  });

  it("prices zero as zero", () => {
    expect(unitPrice(0, "CASH")).toBe(0);
  });

  it.each([-1, 10.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid list cents %s",
    (listCents) => {
      expect(() => unitPrice(listCents, "CASH")).toThrow(PricingError);
    },
  );

  it.each([-1, 2.5, Number.NaN])("rejects invalid surcharge bps %s", (bps) => {
    expect(() => unitPrice(100_000, "CASH", bps)).toThrow(PricingError);
  });

  it("rejects an unknown price mode", () => {
    expect(() => unitPrice(100_000, "CARD" as never)).toThrow(PricingError);
  });
});

describe("lineTotal", () => {
  it("multiplies unit price by quantity", () => {
    expect(lineTotal(630_000, 8)).toBe(5_040_000);
  });

  it.each([0, -1, 1.5, Number.NaN])("rejects invalid quantity %s", (quantity) => {
    expect(() => lineTotal(630_000, quantity)).toThrow(PricingError);
  });

  it("rejects invalid unit price cents", () => {
    expect(() => lineTotal(-100, 1)).toThrow(PricingError);
  });
});

describe("orderTotal with reference receipt 3260", () => {
  it("matches the receipt cash unit prices and total in CASH mode", () => {
    const result = orderTotal(RECEIPT_3260_LINES, "CASH");

    expect(result.lines.map((line) => line.unitPriceCents)).toEqual(
      RECEIPT_3260_LINES.map((line) => line.cashUnitPriceCents),
    );
    expect(result.lines.map((line) => line.lineTotalCents)).toEqual(
      RECEIPT_3260_LINES.map((line) => line.cashUnitPriceCents * line.quantity),
    );
    expect(result.totalCents).toBe(RECEIPT_3260_CASH_TOTAL_CENTS);
    expect(result.totalCents).toBe(43_290_000);
  });

  it("totals the list prices in LIST mode", () => {
    const result = orderTotal(RECEIPT_3260_LINES, "LIST");

    expect(result.totalCents).toBe(RECEIPT_3260_LIST_TOTAL_CENTS);
    expect(result.totalCents).toBe(47_619_000);
  });

  it("preserves the input line data alongside the computed prices", () => {
    const [first] = orderTotal(RECEIPT_3260_LINES, "CASH").lines;

    expect(first).toMatchObject({
      description: "ALFAJOR SECRETO X 6 UNIDADES",
      listUnitPriceCents: 1_232_000,
      quantity: 1,
      unitPriceCents: 1_120_000,
      lineTotalCents: 1_120_000,
    });
  });

  it("returns a zero total for an empty order", () => {
    expect(orderTotal([], "CASH")).toEqual({ lines: [], totalCents: 0 });
  });

  it("rejects a line with an invalid quantity", () => {
    expect(() => orderTotal([{ listUnitPriceCents: 100_000, quantity: 0 }], "LIST")).toThrow(
      PricingError,
    );
  });
});
