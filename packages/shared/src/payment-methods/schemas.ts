import { z } from "zod";

import { priceModeSchema } from "../common/schemas.js";

export const paymentMethodSchema = z.object({
  id: z.number(),
  code: z.string(),
  name: z.string(),
  /** Price mode applied to new orders unless the order overrides it. */
  defaultPriceMode: priceModeSchema,
});

export const paymentMethodListResponseSchema = z.object({
  paymentMethods: z.array(paymentMethodSchema),
});

export type PaymentMethodResponse = z.infer<typeof paymentMethodSchema>;
export type PaymentMethodListResponse = z.infer<typeof paymentMethodListResponseSchema>;
