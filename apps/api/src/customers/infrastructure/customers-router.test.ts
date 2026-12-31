import type { RequestListener } from "node:http";

import type { UserRole } from "@pedidos/shared";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import {
  createTestDependencies,
  InMemoryCustomerRepository,
  InMemoryLocalityRepository,
} from "../../test-support/in-memory.js";
import { signedIn } from "../../test-support/session.js";
import type { Customer } from "../domain/customer.js";

const resistencia = { id: 1, name: "Resistencia", postalCode: "3503" };
const barranqueras = { id: 2, name: "Barranqueras", postalCode: "3503" };
const kiosco: Customer = {
  id: 7,
  name: "KIOSCO ONE",
  address: "AV 9 DE JULIO 3405",
  phone: "3624594298",
  locality: resistencia,
  notes: null,
  archivedAt: null,
};
const almacen: Customer = {
  id: 8,
  name: "ALMACEN SUR",
  address: null,
  phone: null,
  locality: null,
  notes: "Abre a la tarde",
  archivedAt: null,
};
const cerrado: Customer = {
  id: 9,
  name: "KIOSCO CERRADO",
  address: null,
  phone: null,
  locality: null,
  notes: null,
  archivedAt: new Date("2026-12-01T12:00:00.000Z"),
};

const searchView = ({ id, name, address, phone, locality }: Customer) => ({
  id,
  name,
  address,
  phone,
  locality,
});
const detailView = (customer: Customer) => ({
  ...customer,
  archivedAt: customer.archivedAt?.toISOString() ?? null,
});

async function setup(role: UserRole = "SELLER") {
  const customers = new InMemoryCustomerRepository([kiosco, almacen, cerrado]);
  const localities = new InMemoryLocalityRepository([resistencia, barranqueras]);
  const deps = createTestDependencies({ customers, localities });
  const app: RequestListener = await signedIn(createApp(deps), deps.auth, { role });
  return { customers, app };
}

describe("GET /customers (order-form search)", () => {
  it("lists active customers with their locality", async () => {
    const { app, customers } = await setup();

    const response = await request(app).get("/customers");

    expect(response.status).toBe(200);
    expect(response.body.customers).toEqual([kiosco, almacen].map(detailView));
    expect(response.body.customers.map(searchView)).toEqual([kiosco, almacen].map(searchView));
    expect(customers.searches).toEqual([{ text: null, status: "active", limit: 50, offset: 0 }]);
  });

  it("passes the trimmed search text to the repository", async () => {
    const { app, customers } = await setup();

    const response = await request(app).get("/customers").query({ q: "  kiosco " });

    expect(response.status).toBe(200);
    expect(response.body.customers).toEqual([detailView(kiosco)]);
    expect(customers.searches).toEqual([
      { text: "kiosco", status: "active", limit: 50, offset: 0 },
    ]);
  });

  it("treats a blank search as no filter", async () => {
    const { app, customers } = await setup();

    await request(app).get("/customers").query({ q: "   " });

    expect(customers.searches[0]).toMatchObject({ text: null });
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

describe("GET /customers (customers screen)", () => {
  it("answers one page with the total count", async () => {
    const { app } = await setup();

    const response = await request(app).get("/customers").query({ limit: "1", offset: "1" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      customers: [detailView(almacen)],
      total: 2,
      limit: 1,
      offset: 1,
    });
  });

  it("lets an admin list archived or all customers", async () => {
    const { app } = await setup("ADMIN");

    const archived = await request(app).get("/customers").query({ status: "archived" });
    const all = await request(app).get("/customers").query({ status: "all" });

    expect(archived.body.customers).toEqual([detailView(cerrado)]);
    expect(all.body.total).toBe(3);
  });

  it("answers 403 when a seller asks for archived customers", async () => {
    const { app, customers } = await setup();

    for (const status of ["archived", "all"]) {
      const response = await request(app).get("/customers").query({ status });
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
    }
    expect(customers.searches).toEqual([]);
  });
});

describe("GET /customers/:id", () => {
  it("answers the customer", async () => {
    const { app } = await setup();

    const response = await request(app).get("/customers/7");

    expect(response.status).toBe(200);
    expect(response.body).toEqual(detailView(kiosco));
  });

  it("answers 404 for a missing customer, and for an archived one unless admin", async () => {
    const seller = await setup();
    const admin = await setup("ADMIN");

    expect((await request(seller.app).get("/customers/99")).status).toBe(404);
    expect((await request(seller.app).get("/customers/9")).status).toBe(404);
    expect((await request(admin.app).get("/customers/9")).body).toEqual(detailView(cerrado));
  });
});

describe("POST /customers", () => {
  it("creates a customer and answers 201 with its location", async () => {
    const { app } = await setup();

    const response = await request(app)
      .post("/customers")
      .send({ name: "  NUEVO CLIENTE ", address: "CALLE 1", localityId: 2, phone: "" });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: 10,
      name: "NUEVO CLIENTE",
      address: "CALLE 1",
      phone: null,
      locality: barranqueras,
      notes: null,
      archivedAt: null,
    });
    expect(response.headers["location"]).toBe("/customers/10");
    expect((await request(app).get("/customers").query({ q: "nuevo" })).body.total).toBe(1);
  });

  it("answers 400 for a blank name", async () => {
    const { app } = await setup();

    const response = await request(app).post("/customers").send({ name: " " });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([expect.objectContaining({ path: "name" })]);
  });

  it("answers 400 on localityId for an unknown locality", async () => {
    const { app } = await setup();

    const response = await request(app).post("/customers").send({ name: "X", localityId: 99 });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      details: [{ path: "localityId", message: "Unknown locality" }],
    });
  });
});

describe("PATCH /customers/:id", () => {
  it("changes only the given fields", async () => {
    const { app } = await setup();

    const response = await request(app)
      .patch("/customers/7")
      .send({ phone: "362 111", notes: "Pagar al contado", localityId: null });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      detailView({ ...kiosco, phone: "362 111", notes: "Pagar al contado", locality: null }),
    );
  });

  it("answers 404 for a missing customer and 400 for an unknown locality", async () => {
    const { app } = await setup();

    expect((await request(app).patch("/customers/99").send({ name: "X" })).status).toBe(404);
    const unknownLocality = await request(app).patch("/customers/7").send({ localityId: 99 });
    expect(unknownLocality.status).toBe(400);
    expect(unknownLocality.body.error.details).toEqual([
      { path: "localityId", message: "Unknown locality" },
    ]);
  });

  it("answers 400 for an empty change", async () => {
    const { app } = await setup();

    expect((await request(app).patch("/customers/7").send({})).status).toBe(400);
  });

  it("does not let a seller edit an archived customer", async () => {
    const { app } = await setup();

    expect((await request(app).patch("/customers/9").send({ name: "X" })).status).toBe(404);
  });
});

describe("POST /customers/:id/archive and /restore", () => {
  it("answers 403 for a seller", async () => {
    const { app } = await setup();

    for (const path of ["/customers/7/archive", "/customers/9/restore"]) {
      const response = await request(app).post(path);
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
    }
  });

  it("archives a customer, hides it from the search, and keeps the first archive date", async () => {
    const { app } = await setup("ADMIN");

    const archived = await request(app).post("/customers/7/archive");
    const again = await request(app).post("/customers/7/archive");

    expect(archived.status).toBe(200);
    expect(archived.body.archivedAt).toEqual(expect.any(String));
    expect(again.body.archivedAt).toBe(archived.body.archivedAt);
    expect((await request(app).get("/customers").query({ q: "kiosco" })).body.customers).toEqual(
      [],
    );
  });

  it("restores a customer idempotently", async () => {
    const { app } = await setup("ADMIN");

    const restored = await request(app).post("/customers/9/restore");
    const again = await request(app).post("/customers/9/restore");

    expect(restored.status).toBe(200);
    expect(restored.body).toEqual(detailView({ ...cerrado, archivedAt: null }));
    expect(again.body).toEqual(restored.body);
  });

  it("answers 404 for a missing customer", async () => {
    const { app } = await setup("ADMIN");

    expect((await request(app).post("/customers/99/archive")).status).toBe(404);
    expect((await request(app).post("/customers/99/restore")).status).toBe(404);
  });
});
