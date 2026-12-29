import type { BusinessProfile } from "../domain/business-profile.js";

export interface BusinessProfileRepository {
  /** The single business profile, or `null` when the database has not been seeded. */
  find(): Promise<BusinessProfile | null>;
}
