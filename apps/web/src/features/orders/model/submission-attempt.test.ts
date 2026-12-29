import type { CreateOrderRequest } from "@pedidos/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../../shared/api/client";
import {
  describeSubmitError,
  newIdempotencyKey,
  submissionAttemptFor,
  UNKNOWN_OUTCOME_MESSAGE,
} from "./submission-attempt";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const request: CreateOrderRequest = {
  customerId: 7,
  paymentMethodId: 2,
  items: [
    { productId: 11, quantity: 2 },
    { productId: 21, quantity: 1 },
  ],
};

let keys = 0;
const nextKey = () => `key-${++keys}`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("submissionAttemptFor", () => {
  it("starts an attempt with a new key", () => {
    expect(submissionAttemptFor(null, request, () => "first")).toEqual({
      idempotencyKey: "first",
      request,
    });
  });

  it("keeps the key while the request is the same, so a retry cannot duplicate the order", () => {
    const first = submissionAttemptFor(null, request, nextKey);

    const retry = submissionAttemptFor(first, structuredClone(request), nextKey);

    expect(retry.idempotencyKey).toBe(first.idempotencyKey);
  });

  it.each<[string, Partial<CreateOrderRequest>]>([
    ["customer", { customerId: 8 }],
    ["payment method", { paymentMethodId: 1 }],
    ["price mode", { priceMode: "CASH" }],
    ["observation", { observation: "Entregar el lunes" }],
    ["items", { items: [{ productId: 11, quantity: 3 }] }],
  ])("uses a new key when the %s changes", (_label, change) => {
    const first = submissionAttemptFor(null, request, nextKey);

    const changed = submissionAttemptFor(first, { ...request, ...change }, nextKey);

    expect(changed.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(changed.request).toEqual({ ...request, ...change });
  });
});

describe("newIdempotencyKey", () => {
  it("returns a v4 UUID", () => {
    expect(newIdempotencyKey()).toMatch(UUID_V4);
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
  });

  it("works without crypto.randomUUID (plain http on the local network)", () => {
    const { getRandomValues } = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: getRandomValues.bind(globalThis.crypto) });

    expect(newIdempotencyKey()).toMatch(UUID_V4);
  });
});

describe("describeSubmitError", () => {
  it.each([
    ["a network failure", new ApiError(0, "NETWORK_ERROR", "unreachable")],
    ["a server error", new ApiError(502, "HTTP_ERROR", "HTTP 502")],
  ])("tells the user a retry is safe after %s", (_label, error) => {
    expect(describeSubmitError(error)).toBe(UNKNOWN_OUTCOME_MESSAGE);
  });

  it("describes business errors with the API messages", () => {
    const error = new ApiError(422, "CUSTOMER_UNAVAILABLE", "archived");

    expect(describeSubmitError(error)).toBe("El cliente no existe o fue archivado.");
  });
});
