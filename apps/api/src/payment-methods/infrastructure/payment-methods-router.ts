import { Router } from "express";
import type { PaymentMethodListResponse } from "@pedidos/shared";

import type { ListPaymentMethods } from "../application/list-payment-methods.js";

export function paymentMethodsRouter(listPaymentMethods: ListPaymentMethods): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const body: PaymentMethodListResponse = { paymentMethods: await listPaymentMethods.execute() };
    res.json(body);
  });

  return router;
}
