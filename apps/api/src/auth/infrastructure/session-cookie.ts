import type { CookieOptions, Request, Response } from "express";

export const SESSION_COOKIE_NAME = "pm_session";

/**
 * Session cookie attributes: not readable from JavaScript, not sent on cross-site subrequests,
 * HTTPS-only in production. `Path=/` because the web proxy serves the API under `/api`.
 */
function cookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, sameSite: "lax", secure, path: "/" };
}

/** Sets the cookie to expire with the server-side session. */
export function setSessionCookie(
  res: Response,
  token: string,
  expiresAt: Date,
  secure: boolean,
): void {
  res.cookie(SESSION_COOKIE_NAME, token, { ...cookieOptions(secure), expires: expiresAt });
}

export function clearSessionCookie(res: Response, secure: boolean): void {
  res.clearCookie(SESSION_COOKIE_NAME, cookieOptions(secure));
}

/** The session token from the `Cookie` header, if any (no cookie-parser dependency needed). */
export function readSessionToken(req: Request): string | undefined {
  const header = req.get("cookie");
  if (!header) return undefined;
  for (const pair of header.split(";")) {
    const separator = pair.indexOf("=");
    if (separator === -1) continue;
    if (pair.slice(0, separator).trim() !== SESSION_COOKIE_NAME) continue;
    const value = pair.slice(separator + 1).trim();
    return value === "" ? undefined : value;
  }
  return undefined;
}
