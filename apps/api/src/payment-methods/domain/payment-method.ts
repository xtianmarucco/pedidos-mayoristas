import type { PriceMode } from "@pedidos/shared";

export interface PaymentMethod {
  readonly id: number;
  /** Stable identifier referenced from code (CASH, CURRENT_ACCOUNT, ...). */
  readonly code: string;
  readonly name: string;
  /** Price mode applied to new orders unless the order overrides it. */
  readonly defaultPriceMode: PriceMode;
}
