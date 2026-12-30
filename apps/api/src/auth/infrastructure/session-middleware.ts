import type { RequestHandler, Response } from "express";
import type { UserRole } from "@pedidos/shared";

import { ForbiddenError, UnauthorizedError } from "../../common/errors.js";
import type { AuthenticateSession } from "../application/sessions.js";
import type { AuthenticatedUser } from "../domain/authenticated-user.js";
import { readSessionToken, setSessionCookie } from "./session-cookie.js";

export interface RequestSession {
  readonly user: AuthenticatedUser;
  readonly tokenHash: string;
}

const SESSION_LOCAL = "session";

/** The session attached to this request by `attachSession`, if any. */
export function currentSession(res: Response): RequestSession | undefined {
  return res.locals[SESSION_LOCAL] as RequestSession | undefined;
}

/** The session attached to this request; throws 401 when there is none. */
export function requiredSession(res: Response): RequestSession {
  const session = currentSession(res);
  if (!session) throw new UnauthorizedError("UNAUTHENTICATED", "A valid session is required");
  return session;
}

/**
 * Resolves the session cookie and attaches its user to the request. A missing or invalid cookie
 * just leaves the request anonymous; whether that is allowed is up to `requireSession`.
 */
export function attachSession(
  authenticate: AuthenticateSession,
  secureCookies: boolean,
): RequestHandler {
  return async (req, res, next) => {
    const token = readSessionToken(req);
    if (!token) return next();
    const session = await authenticate.execute(token);
    if (session) {
      res.locals[SESSION_LOCAL] = {
        user: session.user,
        tokenHash: session.tokenHash,
      } satisfies RequestSession;
      if (session.refreshed) setSessionCookie(res, token, session.expiresAt, secureCookies);
    }
    next();
  };
}

/** 401 unless the request carries a valid session. */
export const requireSession: RequestHandler = (_req, res, next) => {
  requiredSession(res);
  next();
};

/** 403 unless the session user has `role` (401 without a session). */
export function requireRole(role: UserRole): RequestHandler {
  return (_req, res, next) => {
    if (requiredSession(res).user.role !== role) {
      throw new ForbiddenError("FORBIDDEN", "Not allowed for this user");
    }
    next();
  };
}

/**
 * Paths a user who must change the password may still call (plus `/auth/login`, so a browser
 * holding such a session can still sign in as someone else).
 */
const PASSWORD_CHANGE_ALLOWED = new Set([
  "/auth/me",
  "/auth/change-password",
  "/auth/logout",
  "/auth/login",
  "/health",
]);

/** Blocks everything else for a session user flagged must-change-password. */
export const passwordChangeGate: RequestHandler = (req, res, next) => {
  const session = currentSession(res);
  if (session?.user.mustChangePassword && !PASSWORD_CHANGE_ALLOWED.has(req.path)) {
    throw new ForbiddenError(
      "PASSWORD_CHANGE_REQUIRED",
      "The password must be changed before continuing",
    );
  }
  next();
};
