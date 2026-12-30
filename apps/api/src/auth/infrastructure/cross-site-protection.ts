import type { RequestHandler } from "express";

import { ForbiddenError } from "../../common/errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defence for cookie sessions: state-changing requests must come from the same origin.
 * Browsers send `Sec-Fetch-Site`, which must be `same-origin`; without it (older browsers) the
 * `Origin` host, when present, must match `Host` (nginx forwards the public host). Requests with
 * neither header are not browser cross-site requests (e.g. curl) and pass. `SameSite=Lax` on the
 * cookie is the second layer.
 */
export const rejectCrossSiteRequests: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();

  const fetchSite = req.get("sec-fetch-site");
  if (fetchSite !== undefined) {
    if (fetchSite !== "same-origin") throw crossSite();
    return next();
  }

  const origin = req.get("origin");
  if (origin !== undefined && originHost(origin) !== req.get("host")) throw crossSite();
  next();
};

function originHost(origin: string): string | undefined {
  try {
    return new URL(origin).host;
  } catch {
    return undefined;
  }
}

const crossSite = () =>
  new ForbiddenError("CROSS_SITE_REQUEST", "Cross-site requests are not allowed");
