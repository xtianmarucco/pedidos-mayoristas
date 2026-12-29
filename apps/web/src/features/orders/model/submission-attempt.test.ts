import type { CreateOrderRequest } from "@pedidos/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../../shared/api/client";
import {
  describeSubmitError,
  isUnknownOutcome,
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

describe("isUnknownOutcome", () => {
  it.each<[string, unknown]>([
    ["a network failure", new ApiError(0, "NETWORK_ERROR", "unreachable")],
    ["an API 500", new ApiError(500, "INTERNAL_ERROR", "boom")],
    ["an API 503 with the error envelope", new ApiError(503, "SERVICE_UNAVAILABLE", "down")],
    ["a 502 from the proxy", new ApiError(502, "HTTP_ERROR", "HTTP 502")],
    ["a 504 from the gateway", new ApiError(504, "HTTP_ERROR", "HTTP 504")],
    ["a 4xx without the API envelope (proxy page)", new ApiError(499, "HTTP_ERROR", "HTTP 499")],
    ["a 2xx whose body fails validation", new ApiError(201, "INVALID_RESPONSE", "unexpected")],
    ["an aborted request", new DOMException("The operation was aborted.", "AbortError")],
    ["a timed-out request", new DOMException("The operation timed out.", "TimeoutError")],
    ["an unexpected error", new TypeError("navigate is not a function")],
  ])("may have saved the order after %s", (_label, error) => {
    expect(isUnknownOutcome(error)).toBe(true);
  });

  it.each<[string, ApiError]>([
    ["a 400 validation error", new ApiError(400, "VALIDATION_ERROR", "invalid")],
    ["a missing idempotency key", new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED", "required")],
    ["a 404", new ApiError(404, "NOT_FOUND", "missing")],
    ["a 422 business rule", new ApiError(422, "CUSTOMER_UNAVAILABLE", "archived")],
    ["a reused idempotency key", new ApiError(422, "IDEMPOTENCY_KEY_REUSED", "reused")],
  ])("did not save the order after %s", (_label, error) => {
    expect(isUnknownOutcome(error)).toBe(false);
  });
});

describe("describeSubmitError", () => {
  it.each<[string, unknown]>([
    ["a network failure", new ApiError(0, "NETWORK_ERROR", "unreachable")],
    ["a server error", new ApiError(502, "HTTP_ERROR", "HTTP 502")],
    ["a 2xx whose body fails validation", new ApiError(200, "INVALID_RESPONSE", "unexpected")],
    ["an aborted request", new DOMException("The operation was aborted.", "AbortError")],
  ])("tells the user a retry is safe after %s", (_label, error) => {
    expect(describeSubmitError(error)).toBe(UNKNOWN_OUTCOME_MESSAGE);
  });

  it("describes business errors with the API messages", () => {
    const error = new ApiError(422, "CUSTOMER_UNAVAILABLE", "archived");

    expect(describeSubmitError(error)).toBe("El cliente no existe o fue archivado.");
  });

  it("describes validation errors with the API messages", () => {
    const error = new ApiError(400, "VALIDATION_ERROR", "invalid");

    expect(describeSubmitError(error)).toBe(
      "Los datos del pedido no son válidos. Revisá los campos e intentá de nuevo.",
    );
  });
});
