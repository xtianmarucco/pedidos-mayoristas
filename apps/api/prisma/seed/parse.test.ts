import { describe, expect, it } from "vitest";

import {
  mapCustomerRecords,
  mapPriceListRecords,
  parseCsv,
  parsePesosToCents,
  resolveLocalityCode,
} from "./parse.js";

describe("parseCsv", () => {
  it("maps rows to records keyed by the header", () => {
    expect(parseCsv("a,b\n1,2\n3,4\n")).toEqual([
      { a: "1", b: "2" },
      { a: "3", b: "4" },
    ]);
  });

  it("keeps commas and escaped quotes inside quoted fields", () => {
    expect(parseCsv('name,address\nX,"pasaje 2, casa ""24"""\n')).toEqual([
      { name: "X", address: 'pasaje 2, casa "24"' },
    ]);
  });

  it("keeps empty cells empty and accepts CRLF without a trailing newline", () => {
    expect(parseCsv("a,b,c\r\n,x,\r\ny,,")).toEqual([
      { a: "", b: "x", c: "" },
      { a: "y", b: "", c: "" },
    ]);
  });

  it("rejects a row whose column count differs from the header", () => {
    expect(() => parseCsv("a,b\n1,2,3\n")).toThrow(/line 2/);
  });

  it("rejects an unterminated quoted field", () => {
    expect(() => parseCsv('a\n"open\n')).toThrow(/unterminated/i);
  });
});

describe("parsePesosToCents", () => {
  it.each([
    ["14190", 1_419_000],
    ["14.190", 1_419_000],
    ["8.250,00", 825_000],
    ["$ 451,00", 45_100],
    ["0", 0],
    ["1.234.567,5", 123_456_750],
  ])("parses %j as %i cents", (raw, cents) => {
    expect(parsePesosToCents(raw)).toBe(cents);
  });

  it.each(["", "  ", "-", "$ -", "$-"])("parses the empty price %j as null", (raw) => {
    expect(parsePesosToCents(raw)).toBeNull();
  });

  it.each(["abc", "14,190.00", "1.23", "-5", "12,345"])("rejects %j", (raw) => {
    expect(() => parsePesosToCents(raw)).toThrow(/price/i);
  });
});

describe("resolveLocalityCode", () => {
  it.each(["BQRAS", "RCIA", "VILELAS", "MBELEN", " rcia "])("accepts the known code %j", (code) => {
    expect(resolveLocalityCode(code)).toBe(code.trim().toUpperCase());
  });

  it.each(["", "MARGARITA BELEN", "CTES"])("maps %j to null", (code) => {
    expect(resolveLocalityCode(code)).toBeNull();
  });
});

describe("mapCustomerRecords", () => {
  it("trims fields, turns empty cells into null and reports unknown locality codes", () => {
    const { customers, unknownLocalityCodes } = mapCustomerRecords([
      { name: " ANA ", address: "SAN MARTIN 1 ", phone: "3624000000", localityCode: "BQRAS" },
      { name: "BETO", address: "", phone: "", localityCode: "MARGARITA BELEN" },
    ]);

    expect(customers).toEqual([
      { name: "ANA", address: "SAN MARTIN 1", phone: "3624000000", localityCode: "BQRAS" },
      { name: "BETO", address: null, phone: null, localityCode: null },
    ]);
    expect(unknownLocalityCodes).toEqual([{ name: "BETO", code: "MARGARITA BELEN" }]);
  });

  it("rejects a customer without a name", () => {
    expect(() =>
      mapCustomerRecords([{ name: " ", address: "X", phone: "", localityCode: "" }]),
    ).toThrow(/name/);
  });
});

describe("mapPriceListRecords", () => {
  it("maps prices to cents, empty codes and prices to null, and trims names", () => {
    expect(
      mapPriceListRecords([
        {
          category: "Tentación",
          sortOrder: "16",
          code: "552",
          name: " TENTACION X 1 LT - TODDY GALLETITA",
          wholesalePrice: "6930",
          retailPrice: "9900",
        },
        {
          category: "Bombones y postres",
          sortOrder: "28",
          code: "",
          name: "CASSATA x Unidad",
          wholesalePrice: "",
          retailPrice: "2200",
        },
      ]),
    ).toEqual([
      {
        category: "Tentación",
        sortOrder: 16,
        code: "552",
        name: "TENTACION X 1 LT - TODDY GALLETITA",
        wholesalePriceCents: 693_000,
        retailPriceCents: 990_000,
      },
      {
        category: "Bombones y postres",
        sortOrder: 28,
        code: null,
        name: "CASSATA x Unidad",
        wholesalePriceCents: null,
        retailPriceCents: 220_000,
      },
    ]);
  });

  it("rejects a non-integer sort order", () => {
    expect(() =>
      mapPriceListRecords([
        {
          category: "Potes",
          sortOrder: "x",
          code: "",
          name: "POTE",
          wholesalePrice: "1",
          retailPrice: "1",
        },
      ]),
    ).toThrow(/sortOrder/);
  });
});
