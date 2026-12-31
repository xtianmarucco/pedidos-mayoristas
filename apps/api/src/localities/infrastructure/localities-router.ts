import { Router } from "express";
import type { LocalityListResponse } from "@pedidos/shared";

import type { ListLocalities } from "../application/list-localities.js";

export function localitiesRouter(listLocalities: ListLocalities): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const body: LocalityListResponse = { localities: await listLocalities.execute() };
    res.json(body);
  });

  return router;
}
