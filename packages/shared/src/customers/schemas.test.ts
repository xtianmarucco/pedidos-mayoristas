import { describe, expect, it } from "vitest";

import {
  createCustomerRequestSchema,
  customerPageResponseSchema,
  listCustomersQuerySchema,
  searchCustomersQuerySchema,
  updateCustomerRequestSchema,
} from "./schemas.js";

describe("searchCustomersQuerySchema", () => {
  it("trims the search text", () => {
    expect(searchCustomersQuerySchema.parse({ q: "  kiosco " })).toEqual({ q: "kiosco" });
  });

  it("allows a missing search text", () => {
    expect(searchCustomersQuerySchema.parse({})).toEqual({});
  });

  it("rejects a repeated query parameter", () => {
    expect(searchCustomersQuerySchema.safeParse({ q: ["a", "b"] }).success).toBe(false);
  });

  it("rejects search text longer than 100 characters", () => {
    expect(searchCustomersQuerySchema.safeParse({ q: "x".repeat(101) }).success).toBe(false);
  });
});

describe("listCustomersQuerySchema", () => {
  it("defaults to the first page of active customers", () => {
    expect(listCustomersQuerySchema.parse({})).toEqual({ status: "active", limit: 50, offset: 0 });
  });

  it("parses the archived filter and the page", () => {
    expect(
      listCustomersQuerySchema.parse({ q: " sur ", status: "archived", limit: "20", offset: "40" }),
    ).toEqual({ q: "sur", status: "archived", limit: 20, offset: 40 });
  });

  it("rejects an unknown status and a page size above 100", () => {
    expect(listCustomersQuerySchema.safeParse({ status: "deleted" }).success).toBe(false);
    expect(listCustomersQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
  });
});

describe("createCustomerRequestSchema", () => {
  it("trims the name and turns blank optional text into null", () => {
    expect(
      createCustomerRequestSchema.parse({
        name: "  ALMACEN SUR ",
        address: "  ",
        phone: " 362 ",
        notes: "",
        localityId: null,
      }),
    ).toEqual({ name: "ALMACEN SUR", address: null, phone: "362", notes: null, localityId: null });
  });

  it("requires a non-blank name", () => {
    expect(createCustomerRequestSchema.safeParse({}).success).toBe(false);
    expect(createCustomerRequestSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("rejects unknown fields and a non-positive locality id", () => {
    expect(createCustomerRequestSchema.safeParse({ name: "A", archivedAt: null }).success).toBe(
      false,
    );
    expect(createCustomerRequestSchema.safeParse({ name: "A", localityId: 0 }).success).toBe(false);
  });
});

describe("updateCustomerRequestSchema", () => {
  it("accepts a partial change", () => {
    expect(updateCustomerRequestSchema.parse({ phone: " 3624 " })).toEqual({ phone: "3624" });
  });

  it("rejects an empty change and a blank name", () => {
    expect(updateCustomerRequestSchema.safeParse({}).success).toBe(false);
    expect(updateCustomerRequestSchema.safeParse({ name: " " }).success).toBe(false);
  });
});

describe("customerPageResponseSchema", () => {
  it("accepts a page of customers with notes and archive date", () => {
    const page = {
      customers: [
        {
          id: 1,
          name: "A",
          address: null,
          phone: null,
          locality: null,
          notes: null,
          archivedAt: "2026-12-30T10:00:00.000Z",
        },
      ],
      total: 1,
      limit: 50,
      offset: 0,
    };
    expect(customerPageResponseSchema.parse(page)).toEqual(page);
  });
});
