import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { orderSummary } from "../../../test/fixtures";
import { OrderList } from "./OrderList";

describe("OrderList", () => {
  it("shows one row per order with number, customer, payment method and total", () => {
    render(
      <MemoryRouter>
        <OrderList orders={[orderSummary]} />
      </MemoryRouter>,
    );

    const row = screen.getByRole("row", { name: /3261/ });
    expect(within(row).getByText("KIOSCO ONE")).toBeInTheDocument();
    expect(within(row).getByText("Cuenta corriente")).toBeInTheDocument();
    expect(within(row).getByText("$40.000,00")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "3261" })).toHaveAttribute("href", "/orders/1");
  });

  it("shows an empty state", () => {
    render(
      <MemoryRouter>
        <OrderList orders={[]} />
      </MemoryRouter>,
    );

    expect(screen.getByText("Todavía no hay pedidos.")).toBeInTheDocument();
  });
});
