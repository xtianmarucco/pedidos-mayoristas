import { randomUUID } from "node:crypto";
import type { RequestListener } from "node:http";

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../../app.js";
import { createPrismaDependencies } from "../../composition.js";
import { createPrismaClient } from "../../db/client.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { FakePasswordHasher, InMemoryUserStore } from "../../test-support/in-memory.js";
import { signedIn } from "../../test-support/session.js";

const databaseUrl = process.env["DATABASE_URL"];

/**
 * Customers API against PostgreSQL. Fixture customers carry a per-run suffix in their name and are
 * deleted in `afterAll`; other customers and localities are only read. Sessions come from an
 * in-memory user store, so no user rows are created.
 */
describe.skipIf(!databaseUrl)("customers API (database)", () => {
  const suffix = randomUUID();
  let prisma: PrismaClient;
  let admin: RequestListener;
  let seller: RequestListener;

  beforeAll(async () => {
    prisma = createPrismaClient(databaseUrl ?? "");
    const users = new InMemoryUserStore();
    const app = createApp({
      ...createPrismaDependencies(prisma),
      auth: users,
      users,
      passwordHasher: new FakePasswordHasher(),
    });
    admin = await signedIn(app, users, { role: "ADMIN" });
    seller = await signedIn(app, users);
  });

  afterAll(async () => {
    if (!prisma) return;
    try {
      await prisma.customer.deleteMany({ where: { name: { contains: suffix } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const search = async (app: RequestListener) =>
    (await request(app).get("/customers").query({ q: suffix })).body.customers as Array<{
      id: number;
    }>;

  it("creates, edits, archives and restores a customer", async () => {
    const locality = await prisma.locality.findFirstOrThrow({ orderBy: { id: "asc" } });

    const created = await request(seller)
      .post("/customers")
      .send({ name: `INT CLIENTE ${suffix}`, phone: "362 000", localityId: locality.id });
    expect(created.status).toBe(201);
    const id = created.body.id as number;
    expect(created.body).toMatchObject({
      locality: { id: locality.id, name: locality.name },
      archivedAt: null,
    });
    expect((await search(seller)).map((customer) => customer.id)).toEqual([id]);

    const updated = await request(seller)
      .patch(`/customers/${id}`)
      .send({ address: "CALLE INT 1", notes: "Integración", localityId: null });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      address: "CALLE INT 1",
      phone: "362 000",
      notes: "Integración",
      locality: null,
    });
    const unknownLocality = await request(seller)
      .patch(`/customers/${id}`)
      .send({ localityId: 2_000_000_000 });
    expect(unknownLocality.status).toBe(400);

    expect((await request(seller).post(`/customers/${id}/archive`)).status).toBe(403);
    const archived = await request(admin).post(`/customers/${id}/archive`);
    expect(archived.status).toBe(200);
    expect(archived.body.archivedAt).toEqual(expect.any(String));
    expect(await search(seller)).toEqual([]);
    const archivedList = await request(admin)
      .get("/customers")
      .query({ q: suffix, status: "archived" });
    expect(archivedList.body).toMatchObject({ total: 1, customers: [{ id }] });

    const restored = await request(admin).post(`/customers/${id}/restore`);
    expect(restored.body.archivedAt).toBeNull();
    expect((await search(seller)).map((customer) => customer.id)).toEqual([id]);
  });

  it("paginates the search with the total count", async () => {
    for (const letter of ["A", "B", "C"]) {
      await request(seller)
        .post("/customers")
        .send({ name: `INT PAGE ${letter} ${suffix}` });
    }

    const page = await request(seller)
      .get("/customers")
      .query({ q: `INT PAGE`, limit: "2", offset: "1" });
    const mine = await request(seller)
      .get("/customers")
      .query({ q: `page b ${suffix}` });

    expect(page.body).toMatchObject({ limit: 2, offset: 1 });
    expect(page.body.total).toBeGreaterThanOrEqual(3);
    expect(page.body.customers.length).toBeLessThanOrEqual(2);
    expect(mine.body).toMatchObject({ total: 1, customers: [{ name: `INT PAGE B ${suffix}` }] });
  });

  it("lists the localities by name", async () => {
    const response = await request(seller).get("/localities");

    expect(response.status).toBe(200);
    const names = (response.body.localities as Array<{ name: string }>).map(({ name }) => name);
    expect(names.length).toBeGreaterThan(0);
    expect(names).toEqual(
      await prisma.locality
        .findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] })
        .then((rows) => rows.map(({ name }) => name)),
    );
  });
});
