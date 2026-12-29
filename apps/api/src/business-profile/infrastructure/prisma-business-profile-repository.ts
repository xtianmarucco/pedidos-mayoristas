import type { PrismaClient } from "../../generated/prisma/client.js";
import type { BusinessProfileRepository } from "../application/business-profile-repository.js";
import type { BusinessProfile } from "../domain/business-profile.js";

/** The profile is a singleton row with id 1 (enforced by a CHECK constraint). */
const BUSINESS_PROFILE_ID = 1;

export class PrismaBusinessProfileRepository implements BusinessProfileRepository {
  constructor(private readonly prisma: PrismaClient) {}

  find(): Promise<BusinessProfile | null> {
    return this.prisma.businessProfile.findUnique({
      where: { id: BUSINESS_PROFILE_ID },
      select: { name: true, address: true, logoUrl: true },
    });
  }
}
