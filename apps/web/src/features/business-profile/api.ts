import { businessProfileSchema, type BusinessProfileResponse } from "@pedidos/shared";

import { apiRequest } from "../../shared/api/client";

let cached: Promise<BusinessProfileResponse> | null = null;

/**
 * The business profile (`GET /business-profile`), fetched once per session: it only changes when
 * the database is re-seeded. A failed request is not cached, so the next call retries.
 */
export function loadBusinessProfile(): Promise<BusinessProfileResponse> {
  if (!cached) {
    cached = apiRequest("/business-profile", businessProfileSchema).catch((error: unknown) => {
      cached = null;
      throw error;
    });
  }
  return cached;
}

/** Test helper: forgets the cached profile. */
export function resetBusinessProfileCache(): void {
  cached = null;
}
