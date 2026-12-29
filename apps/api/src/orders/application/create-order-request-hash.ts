import { createHash } from "node:crypto";

import type { CreateOrderInput } from "./create-order.js";

/**
 * SHA-256 (hex) of a canonical JSON of a validated create-order request, stored with the
 * idempotency key so a retry can be told apart from a key reused for another order.
 *
 * The canonical form lists the fields in a fixed order, so the property order of the request
 * does not matter, and normalizes the observation the way it is stored (trimmed, blank = none).
 * Item order is kept: it is the line order of the receipt, so reordered items are another order.
 * An explicit `priceMode` equal to the payment method default still differs from an omitted one;
 * the web client always builds the same body for the same draft.
 */
export function createOrderRequestHash(input: CreateOrderInput): string {
  const canonical = [
    input.customerId,
    input.paymentMethodId,
    input.priceMode ?? null,
    input.observation?.trim() || null,
    input.items.map(({ productId, quantity }) => [productId, quantity]),
  ];
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}
