import { ApiError, describeApiError } from "../../shared/api/client";

/** The customer form fields the API can reject. */
export type CustomerField = "name" | "address" | "phone" | "localityId" | "notes";

export type CustomerFieldErrors = Partial<Record<CustomerField, string>>;

const FIELD_MESSAGES: Record<CustomerField, string> = {
  name: "Ingresá un nombre de hasta 200 caracteres.",
  address: "La dirección puede tener hasta 200 caracteres.",
  phone: "El teléfono puede tener hasta 50 caracteres.",
  localityId: "Elegí una localidad de la lista.",
  notes: "Las notas pueden tener hasta 1000 caracteres.",
};

export const MISSING_NAME_MESSAGE = "Ingresá el nombre del cliente.";

const UNKNOWN_LOCALITY_MESSAGE = "La localidad elegida no existe.";

function isCustomerField(value: string): value is CustomerField {
  return value in FIELD_MESSAGES;
}

/**
 * Spanish messages per field of a `VALIDATION_ERROR` answered to a customer create or update
 * (`details` is `[{ path, message }]`); empty for any other error.
 */
export function customerFieldErrors(error: unknown): CustomerFieldErrors {
  if (!(error instanceof ApiError) || error.code !== "VALIDATION_ERROR") return {};
  if (!Array.isArray(error.details)) return {};
  const errors: CustomerFieldErrors = {};
  for (const detail of error.details as unknown[]) {
    if (typeof detail !== "object" || detail === null) continue;
    const { path, message } = detail as { path?: unknown; message?: unknown };
    if (typeof path !== "string" || !isCustomerField(path) || errors[path]) continue;
    errors[path] =
      path === "localityId" && message === "Unknown locality"
        ? UNKNOWN_LOCALITY_MESSAGE
        : FIELD_MESSAGES[path];
  }
  return errors;
}

/** Spanish description of a failed customer operation (or of loading one). */
export function describeCustomerError(error: unknown): string {
  if (error instanceof ApiError && error.code === "NOT_FOUND") {
    return "No se encontró el cliente. Puede que haya sido archivado.";
  }
  if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
    return "Los datos del cliente no son válidos. Revisá los campos.";
  }
  return describeApiError(error);
}
