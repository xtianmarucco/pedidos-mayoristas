import { z } from "zod";

/** `GET /customers?q=`: optional case-insensitive search on name and address. */
export const searchCustomersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
});

export const localitySchema = z.object({
  id: z.number(),
  name: z.string(),
  postalCode: z.string().nullable(),
});

export const customerSchema = z.object({
  id: z.number(),
  name: z.string(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  locality: localitySchema.nullable(),
});

export const customerListResponseSchema = z.object({
  customers: z.array(customerSchema),
});

export type SearchCustomersQuery = z.infer<typeof searchCustomersQuerySchema>;
export type CustomerResponse = z.infer<typeof customerSchema>;
export type CustomerListResponse = z.infer<typeof customerListResponseSchema>;
