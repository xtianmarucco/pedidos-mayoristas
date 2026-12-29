import {
  IDEMPOTENCY_KEY_HEADER,
  orderListResponseSchema,
  orderSchema,
  type CreateOrderRequest,
  type OrderResponse,
  type OrderSummaryResponse,
} from "@pedidos/shared";

import { apiRequest } from "../../shared/api/client";

export async function listOrders(signal?: AbortSignal): Promise<OrderSummaryResponse[]> {
  const options = signal ? { signal } : {};
  const { orders } = await apiRequest("/orders", orderListResponseSchema, options);
  return orders;
}

export function getOrder(id: number, signal?: AbortSignal): Promise<OrderResponse> {
  return apiRequest(`/orders/${id}`, orderSchema, signal ? { signal } : {});
}

/**
 * `POST /orders`. Resend the same `idempotencyKey` to retry the same request: the API answers
 * with the order it already saved (200) instead of creating another one (201).
 */
export function createOrder(
  request: CreateOrderRequest,
  idempotencyKey: string,
): Promise<OrderResponse> {
  return apiRequest("/orders", orderSchema, {
    method: "POST",
    body: request,
    headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
  });
}
