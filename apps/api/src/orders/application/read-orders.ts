import { NotFoundError } from "../../common/errors.js";
import type { Order, OrderSummary } from "../domain/order.js";
import type { OrderPage, OrderRepository } from "./order-repository.js";

/** Lists orders newest first. */
export class ListOrders {
  constructor(private readonly orders: OrderRepository) {}

  execute(page: OrderPage): Promise<OrderSummary[]> {
    return this.orders.list(page);
  }
}

/** Loads one full order, failing with `NotFoundError` when it does not exist. */
export class GetOrder {
  constructor(private readonly orders: OrderRepository) {}

  async execute(id: number): Promise<Order> {
    const order = await this.orders.findById(id);
    if (!order) throw new NotFoundError(`Order ${id} not found`);
    return order;
  }
}
