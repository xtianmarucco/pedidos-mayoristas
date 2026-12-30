import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "./app.js";
import { createTestDependencies } from "./test-support/in-memory.js";
import { signedIn } from "./test-support/session.js";

const app = () => createApp(createTestDependencies());

async function signedInApp(deps = createTestDependencies()) {
  return signedIn(createApp(deps), deps.auth);
}

describe("GET /health", () => {
  it("responds with an ok status", async () => {
    const response = await request(app()).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});

describe("error mapping", () => {
  it("answers 404 with the error envelope for an unknown route", async () => {
    const response = await request(await signedInApp()).get("/nope");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Route GET /nope not found" },
    });
  });

  it("answers 400 for a malformed JSON body", async () => {
    const response = await request(app())
      .post("/orders")
      .set("Content-Type", "application/json")
      .send("{ not json");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "INVALID_JSON", message: "Request body is not valid JSON" },
    });
  });

  it("answers 500 without leaking internals for an unexpected failure", async () => {
    const failing = createTestDependencies();
    failing.paymentMethods.list = () => Promise.reject(new Error("connection refused at 10.0.0.1"));

    const response = await request(await signedInApp(failing)).get("/payment-methods");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Unexpected server error" },
    });
  });
});
