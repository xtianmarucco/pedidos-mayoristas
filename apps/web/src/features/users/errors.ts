import { ApiError, describeApiError } from "../../shared/api/client";

/** Spanish description of a failed account operation. */
export function describeUserError(error: unknown): string {
  if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
    return "Los datos no son válidos. Revisá el nombre y el email.";
  }
  return describeApiError(error);
}
