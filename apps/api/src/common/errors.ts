/**
 * Application errors. The HTTP error middleware maps them to status codes:
 * `ValidationError` and `BadRequestError` -> 400, `UnauthorizedError` -> 401,
 * `ForbiddenError` -> 403, `NotFoundError` -> 404, `ConflictError` -> 409,
 * `BusinessRuleError` -> 422, `TooManyRequestsError` -> 429.
 */

export interface ValidationIssue {
  /** Dotted path of the offending input field (e.g. `items.0.quantity`); empty for the root. */
  readonly path: string;
  readonly message: string;
}

/** The request does not match its schema. */
export class ValidationError extends Error {
  override readonly name = "ValidationError";
  readonly code = "VALIDATION_ERROR";

  constructor(readonly issues: ReadonlyArray<ValidationIssue>) {
    super("Request validation failed");
  }
}

/** The request is malformed outside its validated body (e.g. a missing required header). */
export class BadRequestError extends Error {
  override readonly name = "BadRequestError";

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The requested resource does not exist. */
export class NotFoundError extends Error {
  override readonly name = "NotFoundError";
  readonly code = "NOT_FOUND";
}

/** The request is well-formed but breaks a business rule (e.g. an archived customer). */
export class BusinessRuleError extends Error {
  override readonly name = "BusinessRuleError";

  constructor(
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** The request needs a valid session (or the credentials were wrong). */
export class UnauthorizedError extends Error {
  override readonly name = "UnauthorizedError";

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The session is valid but not allowed to do this. */
export class ForbiddenError extends Error {
  override readonly name = "ForbiddenError";

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The request conflicts with existing data (e.g. an email already in use). */
export class ConflictError extends Error {
  override readonly name = "ConflictError";

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Too many attempts; the client may retry after `retryAfterSeconds`. */
export class TooManyRequestsError extends Error {
  override readonly name = "TooManyRequestsError";

  constructor(
    readonly code: string,
    message: string,
    readonly retryAfterSeconds: number,
  ) {
    super(message);
  }
}
