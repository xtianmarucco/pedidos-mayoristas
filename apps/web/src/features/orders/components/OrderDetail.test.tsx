import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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

  it("shows the seller who took the order", () => {
    render(<OrderDetail order={order} />);

    expect(screen.getByText("Vendedor: Ana Pérez")).toBeInTheDocument();
  });

  it("omits the seller of orders taken before seller accounts", () => {
    render(<OrderDetail order={{ ...order, sellerName: null }} />);

    expect(screen.queryByText(/Vendedor/)).not.toBeInTheDocument();
  });

  it("lists the lines and the total", () => {
    render(<OrderDetail order={order} />);

    const row = screen.getByRole("row", { name: /PALITO BOMBON/ });
    expect(within(row).getByText("1001")).toBeInTheDocument();
    expect(within(row).getByText("$10.000,00")).toBeInTheDocument();
    expect(within(row).getByText("$20.000,00")).toBeInTheDocument();
    expect(screen.getByTestId("order-total")).toHaveTextContent("$40.000,00");
  });

  it("asks to download the receipt PDF", () => {
    const onDownloadReceipt = vi.fn();
    render(<OrderDetail order={order} onDownloadReceipt={onDownloadReceipt} />);

    fireEvent.click(screen.getByRole("button", { name: "Descargar PDF" }));

    expect(onDownloadReceipt).toHaveBeenCalledTimes(1);
  });

  it("shows a busy download button while the PDF is generated", () => {
    render(<OrderDetail order={order} onDownloadReceipt={vi.fn()} downloadingReceipt />);

    expect(screen.getByRole("button", { name: "Generando PDF…" })).toBeDisabled();
  });

  it("shows the receipt error", () => {
    render(
      <OrderDetail
        order={order}
        onDownloadReceipt={vi.fn()}
        receiptError="No se pudo generar el recibo PDF."
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo generar el recibo PDF.");
  });
});
