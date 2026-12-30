import { Prisma } from "../generated/prisma/client.js";

/**
 * True for a P2002 unique violation on `field` (or its index `indexName`). With the `pg` driver
 * adapter the violated index is reported in `meta.driverAdapterError.cause.constraint` instead of
 * `meta.target`; both shapes are accepted.
 */
export function isUniqueViolation(error: unknown, field: string, indexName: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return false;
  }
  const meta = error.meta as
    | {
        target?: unknown;
        driverAdapterError?: {
          cause?: { constraint?: { index?: unknown; fields?: unknown } };
        };
      }
    | undefined;
  const constraint = meta?.driverAdapterError?.cause?.constraint;
  const names = [meta?.target, constraint?.index, constraint?.fields].flat();
  return names.some((name) => name === field || name === indexName);
}
