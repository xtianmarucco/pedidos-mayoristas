import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import {
  createTestDependencies,
  InMemoryCustomerRepository,
} from "../../test-support/in-memory.js";
import { signedIn } from "../../test-support/session.js";
import type { Customer } from "../domain/customer.js";

const resistencia = { id: 1, name: "Resistencia", postalCode: "3503" };
const kiosco: Customer = {
  id: 7,
  name: "KIOSCO ONE",
  address: "AV 9 DE JULIO 3405",
  phone: "3624594298",
  locality: resistencia,
};
const almacen: Customer = {
  id: 8,
  name: "ALMACEN SUR",
  address: null,
  phone: null,
  locality: null,
};

async function setup() {
  const customers = new InMemoryCustomerRepository([kiosco, almacen]);
  const deps = createTestDependencies({ customers });
  return { customers, app: await signedIn(createApp(deps), deps.auth) };
}

describe("GET /customers", () => {
  it("lists customers with their locality", async () => {
    const { app, customers } = await setup();

    const response = await request(app).get("/customers");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ customers: [kiosco, almacen] });
    expect(customers.searches).toEqual([{ text: null, limit: 50 }]);
  });

  it("passes the trimmed search text to the repository", async () => {
    const { app, customers } = await setup();

    const response = await request(app).get("/customers").query({ q: "  kiosco " });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ customers: [kiosco] });
    expect(customers.searches).toEqual([{ text: "kiosco", limit: 50 }]);
  });

  it("treats a blank search as no filter", async () => {
    const { app, customers } = await setup();

    await request(app).get("/customers").query({ q: "   " });

    expect(customers.searches).toEqual([{ text: null, limit: 50 }]);
  });

  it("answers 400 with validation details for a repeated q parameter", async () => {
    const { app } = await setup();

    const response = await request(app).get("/customers?q=a&q=b");

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Request validation failed",
      details: [expect.objectContaining({ path: "q" })],
    });
  });
});
