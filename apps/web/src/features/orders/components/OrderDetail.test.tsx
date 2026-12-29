import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { order } from "../../../test/fixtures";
import { OrderDetail } from "./OrderDetail";

describe("OrderDetail", () => {
  it("shows the header, customer snapshot, payment and observation", () => {
    render(<OrderDetail order={order} />);

    expect(screen.getByRole("heading", { name: "Pedido N° 3261" })).toBeInTheDocument();
    expect(screen.getByText("KIOSCO ONE")).toBeInTheDocument();
    expect(screen.getByText("AV. SAN MARTIN 1234")).toBeInTheDocument();
    expect(screen.getByText("BARRANQUERAS")).toBeInTheDocument();
    expect(screen.getByText("Cuenta corriente")).toBeInTheDocument();
    expect(screen.getByText("Precio contado")).toBeInTheDocument();
    expect(screen.getByText("Entregar a la mañana")).toBeInTheDocument();
  });

  it("lists the lines and the total", () => {
    render(<OrderDetail order={order} />);

    const row = screen.getByRole("row", { name: /PALITO BOMBON/ });
    expect(within(row).getByText("1001")).toBeInTheDocument();
    expect(within(row).getByText("$10.000,00")).toBeInTheDocument();
    expect(within(row).getByText("$20.000,00")).toBeInTheDocument();
    expect(screen.getByTestId("order-total")).toHaveTextContent("$40.000,00");
  });

  it("keeps the PDF download disabled until receipts are available", () => {
    render(<OrderDetail order={order} />);

    expect(screen.getByRole("button", { name: /Descargar PDF/ })).toBeDisabled();
  });
});
