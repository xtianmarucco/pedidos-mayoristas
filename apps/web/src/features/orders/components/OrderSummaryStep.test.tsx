import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { paymentMethods } from "../../../test/fixtures";
import { OrderSummaryStep, type OrderSummaryStepProps } from "./OrderSummaryStep";

function renderSummary(overrides: Partial<OrderSummaryStepProps> = {}) {
  const props: OrderSummaryStepProps = {
    paymentMethods,
    paymentMethodId: 2,
    priceMode: "LIST",
    observation: "",
    lines: [
      {
        key: 11,
        code: "1001",
        name: "PALITO BOMBON",
        quantity: 2,
        unitPriceCents: 1_100_000,
        lineTotalCents: 2_200_000,
      },
    ],
    totalCents: 2_200_000,
    submitting: false,
    error: null,
    onPaymentMethodChange: vi.fn(),
    onApplyCashPriceChange: vi.fn(),
    onObservationChange: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  };
  render(<OrderSummaryStep {...props} />);
  return props;
}

describe("OrderSummaryStep", () => {
  it("shows the payment method, price mode, lines and total", () => {
    renderSummary();

    expect(screen.getByLabelText("Método de pago")).toHaveValue("2");
    expect(screen.getByLabelText("Aplicar precio contado")).not.toBeChecked();
    expect(screen.getByRole("row", { name: /PALITO BOMBON/ })).toBeInTheDocument();
    expect(screen.getByTestId("order-total")).toHaveTextContent("$22.000,00");
  });

  it("checks 'Aplicar precio contado' in cash price mode", () => {
    renderSummary({ priceMode: "CASH" });

    expect(screen.getByLabelText("Aplicar precio contado")).toBeChecked();
  });

  it("reports payment method, cash price and observation changes", () => {
    const props = renderSummary();

    fireEvent.change(screen.getByLabelText("Método de pago"), { target: { value: "1" } });
    expect(props.onPaymentMethodChange).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByLabelText("Aplicar precio contado"));
    expect(props.onApplyCashPriceChange).toHaveBeenCalledWith(true);
    fireEvent.change(screen.getByLabelText("Observación"), { target: { value: "Hola" } });
    expect(props.onObservationChange).toHaveBeenCalledWith("Hola");
  });

  it("limits the observation to 500 characters", () => {
    renderSummary({ observation: "abc" });

    expect(screen.getByLabelText("Observación")).toHaveAttribute("maxLength", "500");
    expect(screen.getByText("3/500")).toBeInTheDocument();
  });

  it("needs a payment method before confirming", () => {
    renderSummary({ paymentMethodId: null });

    expect(screen.getByLabelText("Aplicar precio contado")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Confirmar pedido" })).toBeDisabled();
  });

  it("disables confirming while submitting and shows errors", () => {
    renderSummary({ submitting: true, error: "Algo salió mal" });

    expect(screen.getByRole("button", { name: "Guardando…" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Algo salió mal");
  });
});
