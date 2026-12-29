/**
 * Reference wholesale receipt No. 3260 (17 lines, paid in cash).
 * List unit prices are the wholesale list prices (10% surcharge included), in cents.
 * `cashUnitPriceCents` is the unit price printed on the receipt for the cash price mode.
 */
export interface Receipt3260Line {
  readonly description: string;
  readonly listUnitPriceCents: number;
  readonly cashUnitPriceCents: number;
  readonly quantity: number;
}

const pesos = (amount: number): number => amount * 100;

export const RECEIPT_3260_LINES: ReadonlyArray<Receipt3260Line> = [
  {
    description: "ALFAJOR SECRETO X 6 UNIDADES",
    listUnitPriceCents: pesos(12320),
    cashUnitPriceCents: pesos(11200),
    quantity: 1,
  },
  {
    description: "ALMENDRADO x 8 unidades",
    listUnitPriceCents: pesos(8250),
    cashUnitPriceCents: pesos(7500),
    quantity: 1,
  },
  {
    description: "BOMBON CROCANTE x 8 unidades",
    listUnitPriceCents: pesos(11220),
    cashUnitPriceCents: pesos(10200),
    quantity: 2,
  },
  {
    description: "BOMBON ESCOCES x 8 unidades",
    listUnitPriceCents: pesos(13090),
    cashUnitPriceCents: pesos(11900),
    quantity: 2,
  },
  {
    description: "FRAMBUESA DOBLE CHOCOLATE GRIDO",
    listUnitPriceCents: pesos(5720),
    cashUnitPriceCents: pesos(5200),
    quantity: 3,
  },
  {
    description: "FRUTILLAS DOBLE CHOCOLATE GRIDO",
    listUnitPriceCents: pesos(5720),
    cashUnitPriceCents: pesos(5200),
    quantity: 2,
  },
  {
    description: "BARRA DELICIA",
    listUnitPriceCents: pesos(8690),
    cashUnitPriceCents: pesos(7900),
    quantity: 2,
  },
  {
    description: "POTE FAMILIAR X 3 LTS. - N4",
    listUnitPriceCents: pesos(14190),
    cashUnitPriceCents: pesos(12900),
    quantity: 5,
  },
  {
    description: "POTE FAMILIAR X 3 LTS. - N2",
    listUnitPriceCents: pesos(14190),
    cashUnitPriceCents: pesos(12900),
    quantity: 5,
  },
  {
    description: "TENTACION X 1 LT - CHOCOLATE C/ ALMENDRAS",
    listUnitPriceCents: pesos(6930),
    cashUnitPriceCents: pesos(6300),
    quantity: 4,
  },
  {
    description: "TENTACION X 1 LT - DDL GRANIZADO",
    listUnitPriceCents: pesos(6930),
    cashUnitPriceCents: pesos(6300),
    quantity: 8,
  },
  {
    description: "TENTACION X 1 LT - FRUTILLA",
    listUnitPriceCents: pesos(6930),
    cashUnitPriceCents: pesos(6300),
    quantity: 3,
  },
  {
    description: "TENTACION X 1 LT - GRANIZADO",
    listUnitPriceCents: pesos(6930),
    cashUnitPriceCents: pesos(6300),
    quantity: 3,
  },
  {
    description: "TENTACION X 1 LT - TODDY GALLETITA",
    listUnitPriceCents: pesos(6930),
    cashUnitPriceCents: pesos(6300),
    quantity: 2,
  },
  {
    description: "TORTAS GRIDO",
    listUnitPriceCents: pesos(13420),
    cashUnitPriceCents: pesos(12200),
    quantity: 2,
  },
  {
    description: "TORTAS COOKIE & CREMA (OREO)",
    listUnitPriceCents: pesos(13420),
    cashUnitPriceCents: pesos(12200),
    quantity: 3,
  },
  {
    description: "TORTAS FRUTILLA A LA CREMA",
    listUnitPriceCents: pesos(13420),
    cashUnitPriceCents: pesos(12200),
    quantity: 1,
  },
];

/** Receipt total in cash price mode: $432.900. */
export const RECEIPT_3260_CASH_TOTAL_CENTS = pesos(432_900);

/** Same order priced in list mode: $476.190. */
export const RECEIPT_3260_LIST_TOTAL_CENTS = pesos(476_190);
