import {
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

export function createOrder(request: CreateOrderRequest): Promise<OrderResponse> {
  return apiRequest("/orders", orderSchema, { method: "POST", body: request });
}
