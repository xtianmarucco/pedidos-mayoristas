import { Router, type Response } from "express";
import {
  createCustomerRequestSchema,
  idParamsSchema,
  listCustomersQuerySchema,
  updateCustomerRequestSchema,
  type CustomerDetailResponse,
  type CustomerPageResponse,
} from "@pedidos/shared";

import { requireRole, requiredSession } from "../../auth/infrastructure/session-middleware.js";
import { parseRequest } from "../../common/http/validation.js";
import type {
  ArchiveCustomer,
  CreateCustomer,
  GetCustomer,
  ListCustomers,
  RestoreCustomer,
  UpdateCustomer,
} from "../application/manage-customers.js";
import type { Customer } from "../domain/customer.js";

export interface CustomerUseCases {
  readonly listCustomers: ListCustomers;
  readonly getCustomer: GetCustomer;
  readonly createCustomer: CreateCustomer;
  readonly updateCustomer: UpdateCustomer;
  readonly archiveCustomer: ArchiveCustomer;
  readonly restoreCustomer: RestoreCustomer;
}

const role = (res: Response) => requiredSession(res).user.role;

/**
 * Customers for every signed-in user; archive and restore are admin-only. `GET /` with only `q`
 * keeps serving the order-form search (active customers, `{ customers }` with extra page fields).
 */
export function customersRouter({
  listCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  archiveCustomer,
  restoreCustomer,
}: CustomerUseCases): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const query = parseRequest(listCustomersQuerySchema, req.query);
    const page = await listCustomers.execute(query, role(res));
    const body: CustomerPageResponse = {
      customers: page.customers.map(toCustomerResponse),
      total: page.total,
      limit: query.limit,
      offset: query.offset,
    };
    res.json(body);
  });

  router.post("/", async (req, res) => {
    const input = parseRequest(createCustomerRequestSchema, req.body);
    const created = await createCustomer.execute(input);
    res.status(201).location(`/customers/${created.id}`).json(toCustomerResponse(created));
  });

  router.get("/:id", async (req, res) => {
    const { id } = parseRequest(idParamsSchema, req.params);
    res.json(toCustomerResponse(await getCustomer.execute(id, role(res))));
  });

  router.patch("/:id", async (req, res) => {
    const { id } = parseRequest(idParamsSchema, req.params);
    const changes = parseRequest(updateCustomerRequestSchema, req.body);
    res.json(toCustomerResponse(await updateCustomer.execute(id, changes, role(res))));
  });

  router.post("/:id/archive", requireRole("ADMIN"), async (req, res) => {
    const { id } = parseRequest(idParamsSchema, req.params);
    res.json(toCustomerResponse(await archiveCustomer.execute(id)));
  });

  router.post("/:id/restore", requireRole("ADMIN"), async (req, res) => {
    const { id } = parseRequest(idParamsSchema, req.params);
    res.json(toCustomerResponse(await restoreCustomer.execute(id)));
  });

  return router;
}

function toCustomerResponse(customer: Customer): CustomerDetailResponse {
  return {
    id: customer.id,
    name: customer.name,
    address: customer.address,
    phone: customer.phone,
    locality: customer.locality,
    notes: customer.notes,
    archivedAt: customer.archivedAt?.toISOString() ?? null,
  };
}
