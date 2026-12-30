import { createHash, randomBytes } from "node:crypto";

/** A new random session token (256 bits, base64url): sent only in the session cookie. */
export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * SHA-256 (hex) of a session token. Only this is stored, so a database leak does not expose
 * usable sessions. A fast hash is enough: the token is random, not a password.
 */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
