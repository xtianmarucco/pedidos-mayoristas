import { describe, expect, it } from "vitest";

import { NotFoundError } from "../../common/errors.js";
import { InMemoryOrderRepository } from "../../test-support/in-memory.js";
import { GetOrder, ListOrders } from "./read-orders.js";

describe("GetOrder", () => {
  it("raises NotFoundError for a missing order", async () => {
    const getOrder = new GetOrder(new InMemoryOrderRepository());

    await expect(getOrder.execute(42)).rejects.toThrow(NotFoundError);
    await expect(getOrder.execute(42)).rejects.toThrow("Order 42 not found");
  });
});

describe("ListOrders", () => {
  it("returns an empty page when there are no orders", async () => {
    const listOrders = new ListOrders(new InMemoryOrderRepository());

    expect(await listOrders.execute({ limit: 50, offset: 0 })).toEqual([]);
  });
});
