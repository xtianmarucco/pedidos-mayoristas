import { z } from "zod";

import { idSchema } from "../common/schemas.js";

/** `GET /customers?q=`: optional case-insensitive search on name and address. */
export const searchCustomersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
});

/** Default and largest page size of `GET /customers`. */
export const DEFAULT_CUSTOMERS_PAGE_SIZE = 50;
export const MAX_CUSTOMERS_PAGE_SIZE = 100;

/**
 * Which customers `GET /customers` lists: `active` (default, what the order form searches),
 * `archived` or `all`. Anything but `active` is for admins only.
 */
export const customerStatusFilterSchema = z.enum(["active", "archived", "all"]);

const queryInteger = z.string().regex(/^\d+$/, "Expected a non-negative integer").transform(Number);

/**
 * `GET /customers?q=&status=&limit=&offset=`: the order-form search (`q` only) plus the filter and
 * page the customers screen uses. Ordered by name.
 */
export const listCustomersQuerySchema = searchCustomersQuerySchema.extend({
  status: customerStatusFilterSchema.default("active"),
  limit: queryInteger
    .pipe(z.int().min(1).max(MAX_CUSTOMERS_PAGE_SIZE))
    .default(DEFAULT_CUSTOMERS_PAGE_SIZE),
  offset: queryInteger.pipe(z.int().min(0)).default(0),
});

const customerNameSchema = z.string().trim().min(1).max(200);

/** Optional free text: trimmed, and blank means "no value" (`null`). */
const optionalTextSchema = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

const customerFieldsSchema = {
  address: optionalTextSchema(200),
  phone: optionalTextSchema(50),
  localityId: idSchema.nullable().optional(),
  notes: optionalTextSchema(1000),
};

/** `POST /customers`: only the name is required. Duplicate names are allowed. */
export const createCustomerRequestSchema = z.strictObject({
  name: customerNameSchema,
  ...customerFieldsSchema,
});

/** `PATCH /customers/:id`: the fields to change; `null` clears an optional one. */
export const updateCustomerRequestSchema = z
  .strictObject({
    name: customerNameSchema.optional(),
    ...customerFieldsSchema,
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: "Nothing to update",
  });

export const localitySchema = z.object({
  id: z.number(),
  name: z.string(),
  postalCode: z.string().nullable(),
});

/** `GET /localities`: the locality picker, ordered by name. */
export const localityListResponseSchema = z.object({
  localities: z.array(localitySchema),
});

/** A customer as the order form search shows it. */
export const customerSchema = z.object({
  id: z.number(),
  name: z.string(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  locality: localitySchema.nullable(),
});

/** A customer as the customers screen shows it; `archivedAt` is `null` while active. */
export const customerDetailSchema = customerSchema.extend({
  notes: z.string().nullable(),
  archivedAt: z.iso.datetime().nullable(),
});

/** The order-form view of `GET /customers` (the response also carries the page fields). */
export const customerListResponseSchema = z.object({
  customers: z.array(customerSchema),
});

/** `GET /customers`: one page of customers and how many match in total. */
export const customerPageResponseSchema = z.object({
  customers: z.array(customerDetailSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
});

export type SearchCustomersQuery = z.infer<typeof searchCustomersQuerySchema>;
export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;
export type CustomerStatusFilter = z.infer<typeof customerStatusFilterSchema>;
export type CreateCustomerRequest = z.infer<typeof createCustomerRequestSchema>;
export type UpdateCustomerRequest = z.infer<typeof updateCustomerRequestSchema>;
export type LocalityResponse = z.infer<typeof localitySchema>;
export type LocalityListResponse = z.infer<typeof localityListResponseSchema>;
export type CustomerResponse = z.infer<typeof customerSchema>;
export type CustomerDetailResponse = z.infer<typeof customerDetailSchema>;
export type CustomerListResponse = z.infer<typeof customerListResponseSchema>;
export type CustomerPageResponse = z.infer<typeof customerPageResponseSchema>;
