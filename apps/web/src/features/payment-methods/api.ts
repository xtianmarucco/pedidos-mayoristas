import { paymentMethodListResponseSchema, type PaymentMethodResponse } from "@pedidos/shared";

import { apiRequest } from "../../shared/api/client";

export async function fetchPaymentMethods(signal?: AbortSignal): Promise<PaymentMethodResponse[]> {
  const { paymentMethods } = await apiRequest(
    "/payment-methods",
    paymentMethodListResponseSchema,
    signal ? { signal } : {},
  );
  return paymentMethods;
}
