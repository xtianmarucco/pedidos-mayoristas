import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import {
  createTestDependencies,
  InMemoryLocalityRepository,
} from "../../test-support/in-memory.js";
import { signedIn } from "../../test-support/session.js";

describe("GET /localities", () => {
  it("lists the localities for the picker", async () => {
    const localities = [
      { id: 2, name: "Barranqueras", postalCode: "3503" },
      { id: 1, name: "Resistencia", postalCode: null },
    ];
    const deps = createTestDependencies({
      localities: new InMemoryLocalityRepository(localities),
    });
    const app = await signedIn(createApp(deps), deps.auth);

    const response = await request(app).get("/localities");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ localities });
  });

  it("needs a session", async () => {
    const response = await request(createApp(createTestDependencies())).get("/localities");

    expect(response.status).toBe(401);
  });
});
