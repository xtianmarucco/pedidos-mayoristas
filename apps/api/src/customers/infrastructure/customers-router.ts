import { Router } from "express";
import { searchCustomersQuerySchema, type CustomerListResponse } from "@pedidos/shared";

import { parseRequest } from "../../common/http/validation.js";
import type { SearchCustomers } from "../application/search-customers.js";

export function customersRouter(searchCustomers: SearchCustomers): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const { q } = parseRequest(searchCustomersQuerySchema, req.query);
    const body: CustomerListResponse = { customers: await searchCustomers.execute(q) };
    res.json(body);
  });

  return router;
}
