import type { FulfillmentStatus, PaymentStatus, PriceMode } from "@pedidos/shared";

export interface OrderPaymentMethod {
  readonly id: number;
  readonly code: string;
  readonly name: string;
}

export interface OrderItem {
  readonly id: number;
  readonly productId: number;
  /** Product snapshot at issue time. */
  readonly productCode: string | null;
  readonly productName: string;
  readonly quantity: number;
  readonly listUnitPriceCents: number;
  readonly unitPriceCents: number;
  readonly lineTotalCents: number;
}

export interface OrderSummary {
  readonly id: number;
  readonly number: number;
  readonly issuedAt: Date;
  readonly customerName: string;
  readonly paymentMethod: OrderPaymentMethod;
  readonly priceMode: PriceMode;
  readonly totalCents: number;
  readonly fulfillmentStatus: FulfillmentStatus;
  readonly paymentStatus: PaymentStatus;
}

/** A saved order. Customer and product fields are snapshots taken when it was issued. */
export interface Order extends OrderSummary {
  readonly customerId: number;
  readonly customerAddress: string | null;
  readonly localityName: string | null;
  readonly postalCode: string | null;
  readonly priceListId: number;
  readonly observation: string | null;
  /** Lines in the order they were requested. */
  readonly items: ReadonlyArray<OrderItem>;
}

export interface NewOrderItem {
  readonly productId: number;
  readonly productCode: string | null;
  readonly productName: string;
  readonly quantity: number;
  readonly listUnitPriceCents: number;
  readonly unitPriceCents: number;
  readonly lineTotalCents: number;
  readonly sortOrder: number;
}

/** A priced order ready to be stored. */
export interface NewOrder {
  readonly number: number;
  readonly customerId: number;
  readonly customerName: string;
  readonly customerAddress: string | null;
  readonly localityName: string | null;
  readonly postalCode: string | null;
  readonly priceListId: number;
  readonly paymentMethodId: number;
  readonly priceMode: PriceMode;
  readonly observation: string | null;
  readonly totalCents: number;
  readonly items: ReadonlyArray<NewOrderItem>;
}
