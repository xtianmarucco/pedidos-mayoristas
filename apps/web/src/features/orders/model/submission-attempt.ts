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

/**
 * Whether the order may have been saved although the confirmation did not get a clear answer.
 * Only an answer from the API itself saying the request was rejected (a 4xx with its error
 * envelope) proves nothing was saved; everything else may have committed, and retrying with the
 * same idempotency key is safe because the API replays a saved order instead of creating another.
 *
 * | Failure                                                   | Saved?  | Message shown            |
 * | --------------------------------------------------------- | ------- | ------------------------ |
 * | `NETWORK_ERROR` (no response, connection dropped)         | maybe   | safe retry               |
 * | any 5xx, with or without the API envelope                 | maybe   | safe retry               |
 * | `HTTP_ERROR` (no API envelope: proxy/gateway page, any    | maybe   | safe retry               |
 * |   status, e.g. 502/503/504)                               |         |                          |
 * | `INVALID_RESPONSE` (2xx whose body failed validation)     | maybe   | safe retry               |
 * | `AbortError` / `TimeoutError` (confirmations take no      | maybe   | safe retry               |
 * |   abort signal, so an abort never comes from the user)    |         |                          |
 * | anything that is not an `ApiError` (unexpected failure)   | maybe   | safe retry               |
 * | 4xx with the API envelope: 400 `VALIDATION_ERROR`,        | no      | the API error's message  |
 * |   `IDEMPOTENCY_KEY_*`, 404, 422 business rules            |         |                          |
 *
 * The page keeps the idempotency key for every "maybe" (a retry of the same body reuses it); only
 * 422 `IDEMPOTENCY_KEY_REUSED` drops it.
 */
export function isUnknownOutcome(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  if (error.code === "NETWORK_ERROR" || error.code === "HTTP_ERROR") return true;
  if (error.code === "INVALID_RESPONSE") return true;
  return error.status < 400 || error.status >= 500;
}

/** User-facing message for a failed confirmation. */
export function describeSubmitError(error: unknown): string {
  return isUnknownOutcome(error) ? UNKNOWN_OUTCOME_MESSAGE : describeApiError(error);
}
