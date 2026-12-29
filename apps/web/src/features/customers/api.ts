import { customerListResponseSchema, type CustomerResponse } from "@pedidos/shared";

import { apiRequest } from "../../shared/api/client";

/** `GET /customers?q=`: case-insensitive search on name and address (all customers when empty). */
export async function searchCustomers(
  query: string,
  signal?: AbortSignal,
): Promise<CustomerResponse[]> {
  const search = query === "" ? "" : `?${new URLSearchParams({ q: query })}`;
  const { customers } = await apiRequest(
    `/customers${search}`,
    customerListResponseSchema,
    signal ? { signal } : {},
  );
  return customers;
}
