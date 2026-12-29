import { z } from "zod";

import type { PriceMode } from "../pricing/index.js";

/** Largest value of a PostgreSQL `integer` column (ids, quantities). */
export const MAX_DB_INT = 2_147_483_647;

/** Database id: a positive integer within the PostgreSQL `integer` range. */
export const idSchema = z.int().positive().max(MAX_DB_INT);

/** Database id received as text (URL path segment or query string), e.g. `"42"`. */
export const idParamSchema = z
  .string()
  .regex(/^\d+$/, "Expected a positive integer")
  .transform(Number)
  .pipe(idSchema);

/** Route params with a numeric `:id`. */
export const idParamsSchema = z.object({ id: idParamSchema });

export const priceModeSchema = z.enum(["LIST", "CASH"]) satisfies z.ZodType<PriceMode>;

/** Body of every API error response. `details` lists validation issues when present. */
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
