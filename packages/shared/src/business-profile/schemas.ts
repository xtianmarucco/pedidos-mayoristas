import { z } from "zod";

/**
 * `GET /business-profile`: the business data printed on the receipt header. Internal settings
 * (cash surcharge, next order number) are deliberately not exposed.
 */
export const businessProfileSchema = z.object({
  name: z.string().min(1),
  address: z.string(),
  logoUrl: z.string().nullable(),
});

export type BusinessProfileResponse = z.infer<typeof businessProfileSchema>;
