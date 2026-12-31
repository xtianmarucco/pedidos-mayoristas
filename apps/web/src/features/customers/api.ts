import {
  customerDetailSchema,
  customerListResponseSchema,
  customerPageResponseSchema,
  localityListResponseSchema,
  type CreateCustomerRequest,
  type CustomerDetailResponse,
  type CustomerPageResponse,
  type CustomerResponse,
  type CustomerStatusFilter,
  type LocalityResponse,
  type UpdateCustomerRequest,
} from "@pedidos/shared";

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

export interface CustomerPageQuery {
  readonly q: string;
  /** Only admins may ask for anything but `active`. */
  readonly status: CustomerStatusFilter;
  readonly limit: number;
  readonly offset: number;
}

/**
 * `GET /customers?q=&status=&limit=&offset=`: one page of the customers screen. `status` is sent
 * only when it is not the default (`active`), so sellers never send it.
 */
export function listCustomerPage(
  { q, status, limit, offset }: CustomerPageQuery,
  signal?: AbortSignal,
): Promise<CustomerPageResponse> {
  const params = new URLSearchParams();
  if (q !== "") params.set("q", q);
  if (status !== "active") params.set("status", status);
  params.set("limit", String(limit));
  params.set("offset", String(offset));
  return apiRequest(`/customers?${params}`, customerPageResponseSchema, signal ? { signal } : {});
}

/** `GET /customers/:id` (404 for sellers when the customer is archived). */
export function getCustomer(id: number, signal?: AbortSignal): Promise<CustomerDetailResponse> {
  return apiRequest(`/customers/${id}`, customerDetailSchema, signal ? { signal } : {});
}

export function createCustomer(request: CreateCustomerRequest): Promise<CustomerDetailResponse> {
  return apiRequest("/customers", customerDetailSchema, { method: "POST", body: request });
}

export function updateCustomer(
  id: number,
  changes: UpdateCustomerRequest,
): Promise<CustomerDetailResponse> {
  return apiRequest(`/customers/${id}`, customerDetailSchema, { method: "PATCH", body: changes });
}

/** `POST /customers/:id/archive` (admins only). */
export function archiveCustomer(id: number): Promise<CustomerDetailResponse> {
  return apiRequest(`/customers/${id}/archive`, customerDetailSchema, { method: "POST" });
}

/** `POST /customers/:id/restore` (admins only). */
export function restoreCustomer(id: number): Promise<CustomerDetailResponse> {
  return apiRequest(`/customers/${id}/restore`, customerDetailSchema, { method: "POST" });
}

/** `GET /localities`: the locality picker, ordered by name. */
export async function listLocalities(signal?: AbortSignal): Promise<LocalityResponse[]> {
  const { localities } = await apiRequest(
    "/localities",
    localityListResponseSchema,
    signal ? { signal } : {},
  );
  return localities;
}
