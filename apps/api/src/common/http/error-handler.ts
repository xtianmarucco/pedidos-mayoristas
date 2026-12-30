import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import type { ErrorResponse } from "@pedidos/shared";

import {
  BadRequestError,
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
  ValidationError,
} from "../errors.js";

/** Answers 404 for any request no router handled. */
export const notFoundHandler: RequestHandler = (req, res) => {
  sendError(res, 404, "NOT_FOUND", `Route ${req.method} ${req.path} not found`);
};

/**
 * Maps errors to the `{ error: { code, message, details? } }` envelope. Unknown errors are logged
 * and answered with a generic 500 so stack traces and internals never reach the client.
 */
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof ValidationError) {
    sendError(res, 400, error.code, error.message, error.issues);
  } else if (error instanceof BadRequestError) {
    sendError(res, 400, error.code, error.message);
  } else if (error instanceof UnauthorizedError) {
    sendError(res, 401, error.code, error.message);
  } else if (error instanceof ForbiddenError) {
    sendError(res, 403, error.code, error.message);
  } else if (error instanceof NotFoundError) {
    sendError(res, 404, error.code, error.message);
  } else if (error instanceof ConflictError) {
    sendError(res, 409, error.code, error.message);
  } else if (error instanceof BusinessRuleError) {
    sendError(res, 422, error.code, error.message, error.details);
  } else if (error instanceof TooManyRequestsError) {
    res.set("Retry-After", String(error.retryAfterSeconds));
    sendError(res, 429, error.code, error.message);
  } else if (isClientHttpError(error)) {
    // Raised by `express.json()` (malformed JSON, payload too large, ...).
    if (error.type === "entity.parse.failed") {
      sendError(res, 400, "INVALID_JSON", "Request body is not valid JSON");
    } else {
      sendError(res, error.status, "BAD_REQUEST", error.message);
    }
  } else {
    console.error("Unhandled request error:", error);
    sendError(res, 500, "INTERNAL_ERROR", "Unexpected server error");
  }
};

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const body: ErrorResponse = {
    error: details === undefined ? { code, message } : { code, message, details },
  };
  res.status(status).json(body);
}

interface ClientHttpError {
  readonly status: number;
  readonly message: string;
  readonly type?: string;
}

/** `http-errors` instances with a 4xx status whose message is safe to expose. */
function isClientHttpError(error: unknown): error is ClientHttpError {
  if (typeof error !== "object" || error === null) return false;
  const { status, expose } = error as { status?: unknown; expose?: unknown };
  return typeof status === "number" && status >= 400 && status < 500 && expose === true;
}
