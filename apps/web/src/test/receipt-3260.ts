import type { BusinessProfileResponse, OrderResponse } from "@pedidos/shared";

/** Lines of the paper receipt No. 3260: code, description, quantity and cash unit price (pesos). */
const LINES: ReadonlyArray<readonly [string, string, number, number]> = [
  ["9206", "ALFAJOR SECRETO X 6 UNIDADES", 1, 11_200],
  ["32", "ALMENDRADO x 8 unidades", 1, 7_500],
  ["16", "BOMBON CROCANTE x 8 unidades", 2, 10_200],
  ["18", "BOMBON ESCOCES x 8 unidades", 2, 11_900],
  ["9230", "FRAMBUESA DOBLE CHOCOLATE GRIDO", 3, 5_200],
  ["9231", "FRUTILLAS DOBLE CHOCOLATE GRIDO", 2, 5_200],
  ["7938", "BARRA DELICIA", 2, 7_900],
  ["76", "POTE FAMILIAR X 3 LTS. - N4", 5, 12_900],
  ["74", "POTE FAMILIAR X 3 LTS. - N2", 5, 12_900],
  ["90", "TENTACION X 1 LT - CHOCOLATE C/ ALMENDRAS", 4, 6_300],
  ["88", "TENTACION X 1 LT - DDL GRANIZADO", 8, 6_300],
  ["201", "TENTACION X 1 LT - FRUTILLA", 3, 6_300],
  ["87", "TENTACION X 1 LT - GRANIZADO", 3, 6_300],
  ["552", "TENTACION X 1 LT - TODDY GALLETITA", 2, 6_300],
  ["7695", "TORTAS GRIDO", 2, 12_200],
  ["9072", "TORTAS COOKIE & CREMA (OREO)", 3, 12_200],
  ["9328", "TORTAS FRUTILLA A LA CREMA", 1, 12_200],
];

const items = LINES.map(([code, name, quantity, cashPesos], index) => {
  const unitPriceCents = cashPesos * 100;
  return {
    id: index + 1,
    productId: index + 1,
    productCode: code,
    productName: name,
    quantity,
    // The list price includes the 10% surcharge over the cash price.
    listUnitPriceCents: Math.round(cashPesos * 1.1) * 100,
    unitPriceCents,
    lineTotalCents: unitPriceCents * quantity,
  };
});

/**
 * Receipt No. 3260 as the API would return it: current account paid at cash prices. Issued at
 * 22:30 on 28/12/2026 in Argentina, which is already 29/12 in UTC. Taken before seller accounts
 * existed, so it has no seller.
 */
export const receipt3260Order: OrderResponse = {
  id: 1,
  number: 3260,
  issuedAt: "2026-12-29T01:30:00.000Z",
  customerId: 7,
  customerName: "Kiosco One",
  customerAddress: "Av 9 de Julio 3405",
  localityName: "Resistencia",
  postalCode: "3503",
  priceListId: 1,
  paymentMethod: { id: 2, code: "CURRENT_ACCOUNT", name: "Cuenta corriente" },
  priceMode: "CASH",
  fulfillmentStatus: "PENDING",
  paymentStatus: "UNPAID",
  observation: null,
  sellerName: null,
  createdByUserId: null,
  totalCents: items.reduce((sum, item) => sum + item.lineTotalCents, 0),
  items,
};

export const gridoBarranqueras: BusinessProfileResponse = {
  name: "GRIDO BARRANQUERAS",
  address: "AV CASTELLI 4140",
  logoUrl: null,
};
