import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { products } from "../../../test/fixtures";
import { ProductPicker } from "./ProductPicker";

function renderPicker(overrides: Partial<Parameters<typeof ProductPicker>[0]> = {}) {
  const props = {
    products,
    quantities: { 11: 2 },
    filter: "",
    onFilterChange: vi.fn(),
    onQuantityChange: vi.fn(),
    ...overrides,
  };
  render(<ProductPicker {...props} />);
  return props;
}

describe("ProductPicker", () => {
  it("groups products by category with code, name and wholesale price", () => {
    renderPicker();

    const palitos = screen.getByRole("group", { name: "PALITOS" });
    expect(within(palitos).getByText("PALITO BOMBON")).toBeInTheDocument();
    expect(within(palitos).getByText("1001")).toBeInTheDocument();
    expect(within(palitos).getByText("$11.000,00")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "POTES" })).toBeInTheDocument();
    expect(screen.getByLabelText("Cantidad de PALITO BOMBON")).toHaveValue(2);
  });

  it("disables products without wholesale price", () => {
    renderPicker();

    expect(screen.getByText("Sin precio mayorista")).toBeInTheDocument();
    expect(screen.getByLabelText("Cantidad de CUCURUCHO SUELTO")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Sumar una unidad de CUCURUCHO SUELTO" }),
    ).toBeDisabled();
  });

  it("reports quantity changes from the buttons and the input", () => {
    const props = renderPicker();

    fireEvent.click(screen.getByRole("button", { name: "Sumar una unidad de PALITO BOMBON" }));
    expect(props.onQuantityChange).toHaveBeenLastCalledWith(11, 3);
    fireEvent.click(screen.getByRole("button", { name: "Restar una unidad de PALITO BOMBON" }));
    expect(props.onQuantityChange).toHaveBeenLastCalledWith(11, 1);
    fireEvent.change(screen.getByLabelText("Cantidad de POTE 1 KG"), { target: { value: "4" } });
    expect(props.onQuantityChange).toHaveBeenLastCalledWith(21, 4);
  });

  it("cannot go below zero", () => {
    renderPicker();

    expect(screen.getByRole("button", { name: "Restar una unidad de POTE 1 KG" })).toBeDisabled();
  });

  it("narrows products by name, ignoring case and accents", () => {
    renderPicker({ filter: "frutál" });

    expect(screen.getByText("PALITO FRUTAL")).toBeInTheDocument();
    expect(screen.queryByText("PALITO BOMBON")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "POTES" })).not.toBeInTheDocument();
  });

  it("says when no product matches", () => {
    renderPicker({ filter: "zzz" });

    expect(screen.getByText("Ningún producto coincide con la búsqueda.")).toBeInTheDocument();
  });
});
