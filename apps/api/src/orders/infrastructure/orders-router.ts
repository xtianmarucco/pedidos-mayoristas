import { Router } from "express";
import {
  createOrderRequestSchema,
  IDEMPOTENCY_KEY_HEADER,
  idempotencyKeySchema,
  IDEMPOTENT_REPLAYED_HEADER,
  idParamsSchema,
  listOrdersQuerySchema,
  type OrderListResponse,
  type OrderResponse,
  type OrderSummaryResponse,
} from "@pedidos/shared";

import { currentSession } from "../../auth/infrastructure/session-middleware.js";
import { BadRequestError } from "../../common/errors.js";
import { parseRequest } from "../../common/http/validation.js";
import type { CreateOrder } from "../application/create-order.js";
import type { GetOrder, ListOrders } from "../application/read-orders.js";
import type { Order, OrderSummary } from "../domain/order.js";

export interface OrderUseCases {
  readonly createOrder: CreateOrder;
  readonly listOrders: ListOrders;
  readonly getOrder: GetOrder;
}

export function ordersRouter({ createOrder, listOrders, getOrder }: OrderUseCases): Router {
  const router = Router();

  // 201 when the order was created now; 200 + `Idempotent-Replayed: true` when the key had
  // already created it (a retry), with the same body either way.
  router.post("/", async (req, res) => {
    const idempotencyKey = parseIdempotencyKey(req.get(IDEMPOTENCY_KEY_HEADER));
    const input = parseRequest(createOrderRequestSchema, req.body);
    const user = currentSession(res)?.user;
    const seller = user ? { id: user.id, name: user.name } : null;
    const { order, replayed } = await createOrder.execute(input, idempotencyKey, seller);
    if (replayed) res.status(200).set(IDEMPOTENT_REPLAYED_HEADER, "true");
    else res.status(201);
    res.location(`/orders/${order.id}`).json(toOrderResponse(order));
  });

  router.get("/", async (req, res) => {
    const page = parseRequest(listOrdersQuerySchema, req.query);
    const orders = await listOrders.execute(page);
    const body: OrderListResponse = { ...page, orders: orders.map(toSummaryResponse) };
    res.json(body);
  });

  router.get("/:id", async (req, res) => {
    const { id } = parseRequest(idParamsSchema, req.params);
    res.json(toOrderResponse(await getOrder.execute(id)));
  });

  return router;
}

/**
 * The key is required: the web app is the only client and always sends one, and an order without
 * a key could be duplicated by a retry.
 */
function parseIdempotencyKey(header: string | undefined): string {
  if (header === undefined || header.trim() === "") {
    throw new BadRequestError(
      "IDEMPOTENCY_KEY_REQUIRED",
      `The ${IDEMPOTENCY_KEY_HEADER} header is required`,
    );
  }
  const key = idempotencyKeySchema.safeParse(header.trim());
  if (!key.success) {
    throw new BadRequestError(
      "IDEMPOTENCY_KEY_INVALID",
      `The ${IDEMPOTENCY_KEY_HEADER} header must be a UUID`,
    );
  }
  return key.data.toLowerCase();
}

function toSummaryResponse(order: OrderSummary): OrderSummaryResponse {
  return {
    id: order.id,
    number: order.number,
    issuedAt: order.issuedAt.toISOString(),
    customerName: order.customerName,
    paymentMethod: order.paymentMethod,
    priceMode: order.priceMode,
    totalCents: order.totalCents,
    fulfillmentStatus: order.fulfillmentStatus,
    paymentStatus: order.paymentStatus,
    sellerName: order.sellerName,
  };
}

function toOrderResponse(order: Order): OrderResponse {
  return {
    ...toSummaryResponse(order),
    customerId: order.customerId,
    customerAddress: order.customerAddress,
    localityName: order.localityName,
    postalCode: order.postalCode,
    priceListId: order.priceListId,
    observation: order.observation,
    createdByUserId: order.createdByUserId,
    items: [...order.items],
  };
}
