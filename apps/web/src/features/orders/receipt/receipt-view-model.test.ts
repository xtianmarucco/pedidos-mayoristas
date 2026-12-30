import { describe, expect, it } from "vitest";

import { gridoBarranqueras, receipt3260Order } from "../../../test/receipt-3260";
import { toReceiptViewModel } from "./receipt-view-model";

describe("toReceiptViewModel", () => {
  const receipt = toReceiptViewModel(receipt3260Order, gridoBarranqueras);

  it("prints the business header, number and date in Argentina time", () => {
    expect(receipt.business).toEqual({ name: "GRIDO BARRANQUERAS", address: "AV CASTELLI 4140" });
    expect(receipt.number).toBe("3260");
    // 01:30 UTC on the 29th is still the 28th in Buenos Aires.
    expect(receipt.date).toBe("28/12/2026");
    expect(receipt.fileName).toBe("recibo-3260.pdf");
  });

  it("uses the customer snapshot and the payment method in uppercase", () => {
    expect(receipt.customer).toEqual({
      name: "Kiosco One",
      address: "Av 9 de Julio 3405",
      locality: "Resistencia",
      postalCode: "3503",
    });
    expect(receipt.observation).toBe("");
    expect(receipt.paymentMethod).toBe("CUENTA CORRIENTE");
  });

  it("maps every line with amounts split from the currency sign", () => {
    expect(receipt.lines).toHaveLength(17);
    expect(receipt.lines[0]).toEqual({
      key: 1,
      code: "9206",
      description: "ALFAJOR SECRETO X 6 UNIDADES",
      quantity: "1",
      unitPrice: "11.200,00",
      total: "11.200,00",
    });
    expect(receipt.lines[7]).toMatchObject({ code: "76", quantity: "5", total: "64.500,00" });
  });

  it("prints the seller, or nothing for orders taken before seller accounts", () => {
    expect(receipt.seller).toBeNull();
    const withSeller = toReceiptViewModel(
      { ...receipt3260Order, sellerName: "Ana Pérez", createdByUserId: 2 },
      gridoBarranqueras,
    );
    expect(withSeller.seller).toBe("ANA PÉREZ");
  });

  it("prints the order total like the paper receipt", () => {
    expect(receipt.total).toBe("$432.900,00");
  });

  it("leaves missing snapshot fields blank", () => {
    const blank = toReceiptViewModel(
      {
        ...receipt3260Order,
        customerAddress: null,
        localityName: null,
        postalCode: null,
        observation: "Entregar temprano",
        items: [{ ...receipt3260Order.items[0]!, productCode: null }],
      },
      gridoBarranqueras,
    );

    expect(blank.customer).toMatchObject({ address: "", locality: "", postalCode: "" });
    expect(blank.observation).toBe("Entregar temprano");
    expect(blank.lines[0]?.code).toBe("");
  });
});
