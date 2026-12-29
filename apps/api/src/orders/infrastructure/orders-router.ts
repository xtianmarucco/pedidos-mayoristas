import { Router } from "express";
import {
  createOrderRequestSchema,
  idParamsSchema,
  listOrdersQuerySchema,
  type OrderListResponse,
  type OrderResponse,
  type OrderSummaryResponse,
} from "@pedidos/shared";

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

  router.post("/", async (req, res) => {
    const input = parseRequest(createOrderRequestSchema, req.body);
    const order = await createOrder.execute(input);
    res.status(201).location(`/orders/${order.id}`).json(toOrderResponse(order));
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
    items: [...order.items],
  };
}
