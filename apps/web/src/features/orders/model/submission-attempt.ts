import type { CreateOrderRequest } from "@pedidos/shared";

import { ApiError, describeApiError } from "../../../shared/api/client";

/**
 * One attempt to create an order: the `POST /orders` body and the `Idempotency-Key` sent with it.
 *
 * Key rule: a confirmation reuses the previous attempt's key when it sends exactly the same body
 * (customer, payment method, price mode, observation and items in the same order), so retrying
 * after a lost response never creates a second order: the API replays the saved one. Any change
 * to the body starts a new attempt with a new key. The attempt is dropped (next confirmation gets
 * a new key) when the API answers `IDEMPOTENCY_KEY_REUSED`, and it ends with the page after a
 * successful creation. Binding the key to the body rather than to edit events means that undoing
 * a change brings back the same key, which is still safe: the body is the same order again.
 */
export interface SubmissionAttempt {
  readonly idempotencyKey: string;
  readonly request: CreateOrderRequest;
}

export function submissionAttemptFor(
  previous: SubmissionAttempt | null,
  request: CreateOrderRequest,
  newKey: () => string = newIdempotencyKey,
): SubmissionAttempt {
  if (previous && sameRequest(previous.request, request)) return previous;
  return { idempotencyKey: newKey(), request };
}

/** Bodies are built by `toCreateOrderRequest` with a fixed property order. */
function sameRequest(a: CreateOrderRequest, b: CreateOrderRequest): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * A random v4 UUID. `crypto.randomUUID` only exists in secure contexts (https or localhost), so a
 * tablet opening the app over plain http on the local network falls back to `getRandomValues`.
 */
export function newIdempotencyKey(): string {
  if (typeof globalThis.crypto.randomUUID === "function") return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8]! & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export const UNKNOWN_OUTCOME_MESSAGE =
  "No pudimos confirmar si el pedido se guardó. Reintentá: no se va a duplicar.";

/** Whether the order may have been saved although the response was lost. */
function isUnknownOutcome(error: unknown): boolean {
  return error instanceof ApiError && (error.code === "NETWORK_ERROR" || error.status >= 500);
}

/** User-facing message for a failed confirmation. */
export function describeSubmitError(error: unknown): string {
  return isUnknownOutcome(error) ? UNKNOWN_OUTCOME_MESSAGE : describeApiError(error);
}
