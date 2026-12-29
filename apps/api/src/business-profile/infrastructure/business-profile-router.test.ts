import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import {
  createTestDependencies,
  InMemoryBusinessProfileRepository,
} from "../../test-support/in-memory.js";

describe("GET /business-profile", () => {
  it("returns the receipt header data", async () => {
    const response = await request(createApp(createTestDependencies())).get("/business-profile");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      name: "GRIDO BARRANQUERAS",
      address: "AV CASTELLI 4140",
      logoUrl: null,
    });
  });

  it("answers 404 when the profile is missing", async () => {
    const deps = createTestDependencies({
      businessProfile: new InMemoryBusinessProfileRepository(null),
    });

    const response = await request(createApp(deps)).get("/business-profile");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
