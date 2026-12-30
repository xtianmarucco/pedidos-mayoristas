import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import { createTestDependencies } from "../../test-support/in-memory.js";
import { signedIn } from "../../test-support/session.js";

describe("GET /payment-methods", () => {
  it("lists payment methods with their default price mode", async () => {
    const deps = createTestDependencies();
    const app = await signedIn(createApp(deps), deps.auth);

    const response = await request(app).get("/payment-methods");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      paymentMethods: [
        { id: 1, code: "CASH", name: "Contado efectivo", defaultPriceMode: "CASH" },
        { id: 2, code: "CURRENT_ACCOUNT", name: "Cuenta corriente", defaultPriceMode: "LIST" },
      ],
    });
  });
});
