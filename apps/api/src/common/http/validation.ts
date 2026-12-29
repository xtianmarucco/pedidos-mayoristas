import type { z } from "zod";

import { ValidationError } from "../errors.js";

/** Parses request input with a zod schema, throwing a `ValidationError` (400) on failure. */
export function parseRequest<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((issue) => ({
        path: issue.path.map(String).join("."),
        message: issue.message,
      })),
    );
  }
  return result.data;
}
