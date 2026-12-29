import { NotFoundError } from "../../common/errors.js";
import type { BusinessProfile } from "../domain/business-profile.js";
import type { BusinessProfileRepository } from "./business-profile-repository.js";

/** Loads the business profile, failing with `NotFoundError` when it has not been seeded. */
export class GetBusinessProfile {
  constructor(private readonly businessProfile: BusinessProfileRepository) {}

  async execute(): Promise<BusinessProfile> {
    const profile = await this.businessProfile.find();
    if (!profile) throw new NotFoundError("Business profile not found");
    return profile;
  }
}
