import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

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

  it("shows the seller, or a dash for orders taken before seller accounts", () => {
    render(
      <MemoryRouter>
        <OrderList
          orders={[orderSummary, { ...orderSummary, id: 2, number: 3262, sellerName: null }]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("columnheader", { name: "Vendedor" })).toBeInTheDocument();
    expect(
      within(screen.getByRole("row", { name: /3261/ })).getByText("Ana Pérez"),
    ).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /3262/ })).getByText("—")).toBeInTheDocument();
  });

  it("shows an empty state", () => {
    render(
      <MemoryRouter>
        <OrderList orders={[]} />
      </MemoryRouter>,
    );

    expect(screen.getByText("Todavía no hay pedidos.")).toBeInTheDocument();
  });

  it("downloads the receipt of a row", () => {
    const onDownloadReceipt = vi.fn();
    render(
      <MemoryRouter>
        <OrderList orders={[orderSummary]} onDownloadReceipt={onDownloadReceipt} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Descargar PDF del pedido 3261" }));

    expect(onDownloadReceipt).toHaveBeenCalledWith(orderSummary.id);
  });

  it("disables every row download while one receipt is generated", () => {
    render(
      <MemoryRouter>
        <OrderList
          orders={[orderSummary, { ...orderSummary, id: 2, number: 3262 }]}
          onDownloadReceipt={vi.fn()}
          downloadingOrderId={orderSummary.id}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: "Descargar PDF del pedido 3261" })).toHaveTextContent(
      "Generando…",
    );
    expect(screen.getByRole("button", { name: "Descargar PDF del pedido 3262" })).toBeDisabled();
  });
});
