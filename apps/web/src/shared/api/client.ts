import { errorResponseSchema } from "@pedidos/shared";
import type { z } from "zod";

/** Base path of the API: the Vite dev proxy (and the production reverse proxy) strip it. */
export const API_BASE = "/api";

/**
 * A failed API call. `status` is the HTTP status (0 when the server could not be reached) and
 * `code` the API error code (`VALIDATION_ERROR`, `PRODUCT_UNAVAILABLE`, ...) or one of the
 * client-side codes `HTTP_ERROR`, `NETWORK_ERROR` and `INVALID_RESPONSE`.
 */
export class ApiError extends Error {
  override readonly name = "ApiError";

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    /** Seconds the server asked to wait before retrying (`Retry-After`, sent with 429). */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export interface ApiRequestOptions {
  readonly method?: "GET" | "POST" | "PATCH";
  /** Serialized as JSON. */
  readonly body?: unknown;
  /** Extra request headers (e.g. `Idempotency-Key`). */
  readonly headers?: Readonly<Record<string, string>>;
  readonly signal?: AbortSignal;
  /**
   * A 401 is an expected answer of this call (wrong credentials at login), not a lost session:
   * the unauthorized listener is not notified.
   */
  readonly expectUnauthorized?: boolean;
}

type UnauthorizedListener = () => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();

/**
 * Subscribes `listener` to every unexpected 401 answered by the API (the session expired or was
 * revoked), so the app can send the user back to the login page. Returns a function that
 * unsubscribes this listener only.
 */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  // A copy: a listener may unsubscribe (or subscribe another) while being notified.
  for (const listener of [...unauthorizedListeners]) listener();
}

/**
 * Calls `API_BASE + path` and validates the JSON response with `schema`. Non-2xx answers become
 * an `ApiError` built from the `{ error: { code, message, details? } }` envelope; aborts are
 * rethrown untouched so callers can ignore them.
 */
export async function apiRequest<S extends z.ZodType>(
  path: string,
  schema: S,
  options: ApiRequestOptions = {},
): Promise<z.output<S>> {
  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };
  // The session cookie (httpOnly) goes with same-origin requests only; the browser adds
  // `Sec-Fetch-Site: same-origin`, which the API's cross-site check requires on writes.
  const init: RequestInit = {
    method: options.method ?? "GET",
    headers,
    credentials: "same-origin",
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(options.body);
  }
  if (options.signal) init.signal = options.signal;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, init);
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiError(0, "NETWORK_ERROR", "The server could not be reached");
  }

  const body = await readJson(response);
  if (!response.ok) {
    if (response.status === 401 && !options.expectUnauthorized) notifyUnauthorized();
    const envelope = errorResponseSchema.safeParse(body);
    if (envelope.success) {
      const { code, message, details } = envelope.data.error;
      throw new ApiError(response.status, code, message, details, retryAfter(response));
    }
    throw new ApiError(response.status, "HTTP_ERROR", `HTTP ${response.status}`);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(
      response.status,
      "INVALID_RESPONSE",
      "Unexpected response from the server",
      parsed.error.issues,
    );
  }
  return parsed.data;
}

const MESSAGES_BY_CODE: Record<string, string> = {
  NETWORK_ERROR: "No se pudo conectar con el servidor. Verificá que la API esté en marcha.",
  INVALID_RESPONSE: "El servidor respondió con datos inesperados.",
  VALIDATION_ERROR: "Los datos del pedido no son válidos. Revisá los campos e intentá de nuevo.",
  INVALID_JSON: "Los datos enviados no son válidos.",
  NOT_FOUND: "No se encontró el recurso solicitado.",
  INTERNAL_ERROR: "Error interno del servidor. Intentá de nuevo más tarde.",
  NO_ACTIVE_PRICE_LIST: "No hay una lista de precios vigente.",
  CUSTOMER_UNAVAILABLE: "El cliente no existe o fue archivado.",
  PAYMENT_METHOD_NOT_FOUND: "El método de pago no existe.",
  EMPTY_ORDER: "El pedido necesita al menos un producto.",
  DUPLICATE_PRODUCT: "Un producto aparece más de una vez en el pedido.",
  PRODUCT_UNAVAILABLE: "Algunos productos no existen o fueron archivados.",
  PRODUCT_WITHOUT_PRICE: "Algunos productos no tienen precio mayorista en la lista vigente.",
  ORDER_TOTAL_TOO_LARGE: "El total del pedido es demasiado grande.",
  IDEMPOTENCY_KEY_REUSED:
    "Este pedido ya se había enviado con otros datos. Revisalo y confirmá de nuevo.",
  IDEMPOTENCY_KEY_REQUIRED: "No se pudo identificar el intento de pedido. Confirmá de nuevo.",
  IDEMPOTENCY_KEY_INVALID: "No se pudo identificar el intento de pedido. Confirmá de nuevo.",
  UNAUTHENTICATED: "Tu sesión terminó. Ingresá de nuevo.",
  INVALID_CREDENTIALS: "Email o contraseña incorrectos.",
  PASSWORD_CHANGE_REQUIRED: "Tenés que cambiar la contraseña antes de continuar.",
  INVALID_CURRENT_PASSWORD: "La contraseña actual es incorrecta.",
  FORBIDDEN: "No tenés permiso para realizar esta acción.",
  LAST_ACTIVE_ADMIN: "Tiene que quedar al menos un administrador activo.",
  EMAIL_TAKEN: "Ya existe un usuario con ese email.",
  CROSS_SITE_REQUEST: "El servidor rechazó la solicitud. Recargá la página e intentá de nuevo.",
};

/** User-facing (Spanish) description of any error thrown while calling the API. */
export function describeApiError(error: unknown): string {
  if (!(error instanceof ApiError)) return "Ocurrió un error inesperado.";
  if (error.code === "TOO_MANY_LOGIN_ATTEMPTS") return describeLoginThrottling(error);
  return MESSAGES_BY_CODE[error.code] ?? `No se pudo completar la operación: ${error.message}`;
}

function describeLoginThrottling(error: ApiError): string {
  const wait =
    error.retryAfterSeconds === undefined
      ? "unos minutos"
      : waitDescription(Math.max(1, Math.ceil(error.retryAfterSeconds / 60)));
  return `Demasiados intentos fallidos. Esperá ${wait} e intentá de nuevo.`;
}

function waitDescription(minutes: number): string {
  return minutes === 1 ? "1 minuto" : `${minutes} minutos`;
}

/** `Retry-After` in seconds (the API sends a delay, never an HTTP date). */
function retryAfter(response: Response): number | undefined {
  const value = Number(response.headers.get("Retry-After"));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === "") return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
