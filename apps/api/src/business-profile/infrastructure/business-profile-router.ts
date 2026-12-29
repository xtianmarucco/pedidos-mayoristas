import { Router } from "express";
import type { BusinessProfileResponse } from "@pedidos/shared";

import type { GetBusinessProfile } from "../application/get-business-profile.js";

export function businessProfileRouter(getBusinessProfile: GetBusinessProfile): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { name, address, logoUrl } = await getBusinessProfile.execute();
    const body: BusinessProfileResponse = { name, address, logoUrl };
    res.json(body);
  });

  return router;
}
