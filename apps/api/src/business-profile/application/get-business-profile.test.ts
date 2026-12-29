import { describe, expect, it } from "vitest";

import { NotFoundError } from "../../common/errors.js";
import { InMemoryBusinessProfileRepository } from "../../test-support/in-memory.js";
import { GetBusinessProfile } from "./get-business-profile.js";

describe("GetBusinessProfile", () => {
  it("returns the business profile", async () => {
    const profile = { name: "GRIDO BARRANQUERAS", address: "AV CASTELLI 4140", logoUrl: null };
    const getProfile = new GetBusinessProfile(new InMemoryBusinessProfileRepository(profile));

    expect(await getProfile.execute()).toEqual(profile);
  });

  it("raises NotFoundError when the profile has not been seeded", async () => {
    const getProfile = new GetBusinessProfile(new InMemoryBusinessProfileRepository(null));

    await expect(getProfile.execute()).rejects.toThrow(NotFoundError);
  });
});
