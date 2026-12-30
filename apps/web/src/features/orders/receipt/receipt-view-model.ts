import type { BusinessProfileResponse, OrderResponse } from "@pedidos/shared";

import { formatMoney } from "../../../shared/format/money";

/** Receipts are dated in the business's time zone, whatever the viewer's zone is. */
export const RECEIPT_TIME_ZONE = "America/Argentina/Buenos_Aires";

const receiptDate = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: RECEIPT_TIME_ZONE,
});

export interface ReceiptLine {
  readonly key: number;
  readonly code: string;
  readonly description: string;
  readonly quantity: string;
  /** Amount without the currency sign (`"11.200,00"`); the receipt prints `$` in its own column. */
  readonly unitPrice: string;
  readonly total: string;
}

/** Everything the receipt prints, already formatted as text. */
export interface ReceiptViewModel {
  readonly fileName: string;
  readonly business: { readonly name: string; readonly address: string };
  readonly number: string;
  /** `dd/mm/yyyy` in Argentina time. */
  readonly date: string;
  readonly customer: {
    readonly name: string;
    readonly address: string;
    readonly locality: string;
    readonly postalCode: string;
  };
  readonly observation: string;
  /** Seller name in uppercase; null for orders taken before seller accounts (no line printed). */
  readonly seller: string | null;
  /** Payment method name in uppercase (`CUENTA CORRIENTE`). */
  readonly paymentMethod: string;
  readonly lines: ReadonlyArray<ReceiptLine>;
  /** Total with the currency sign (`$432.900,00`). */
  readonly total: string;
}

/**
 * Maps an order and the business profile to receipt text. Only the order's issue-time snapshot
 * fields are used, so a receipt never changes after the customer or the products do. Unit prices
 * are the prices actually charged (cash prices in CASH price mode).
 */
export function toReceiptViewModel(
  order: OrderResponse,
  profile: BusinessProfileResponse,
): ReceiptViewModel {
  return {
    fileName: `recibo-${order.number}.pdf`,
    business: { name: profile.name, address: profile.address },
    number: String(order.number),
    date: receiptDate.format(new Date(order.issuedAt)),
    customer: {
      name: order.customerName,
      address: order.customerAddress ?? "",
      locality: order.localityName ?? "",
      postalCode: order.postalCode ?? "",
    },
    observation: order.observation ?? "",
    seller: order.sellerName === null ? null : order.sellerName.toLocaleUpperCase("es-AR"),
    paymentMethod: order.paymentMethod.name.toLocaleUpperCase("es-AR"),
    lines: order.items.map((item) => ({
      key: item.id,
      code: item.productCode ?? "",
      description: item.productName,
      quantity: String(item.quantity),
      unitPrice: formatAmount(item.unitPriceCents),
      total: formatAmount(item.lineTotalCents),
    })),
    total: formatMoney(order.totalCents),
  };
}

/** `1120000` -> `"11.200,00"`: the shared money format without the `$` sign. */
function formatAmount(cents: number): string {
  return formatMoney(cents).replace("$", "");
}
