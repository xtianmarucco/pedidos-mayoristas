import {
  DEFAULT_CASH_SURCHARGE_BPS,
  MAX_ITEM_QUANTITY,
  orderTotal,
  type CatalogProductResponse,
  type CreateOrderRequest,
  type CustomerResponse,
  type OrderTotal,
  type PaymentMethodResponse,
  type PriceMode,
} from "@pedidos/shared";

/**
 * Client-side state of the order builder. Everything here is a preview: the API prices the order
 * again (with the business profile surcharge) and is the source of truth.
 *
 * Price mode rule: the effective price mode is the manual override when there is one, otherwise
 * the selected payment method's `defaultPriceMode` (`LIST` while no method is selected). Toggling
 * "Aplicar precio contado" stores an override only when it differs from the method default, and
 * the override persists until a *different* payment method is selected, which clears it.
 */

export type OrderStep = "customer" | "products" | "summary";

export const ORDER_STEPS: ReadonlyArray<OrderStep> = ["customer", "products", "summary"];

export interface OrderDraft {
  readonly step: OrderStep;
  readonly customer: CustomerResponse | null;
  /** Quantity per product id; only positive quantities are stored. */
  readonly quantities: Readonly<Record<number, number>>;
  readonly paymentMethodId: number | null;
  /** Manual exception to the payment method's default price mode. */
  readonly priceModeOverride: PriceMode | null;
  readonly observation: string;
}

export type OrderDraftAction =
  | { readonly type: "selectCustomer"; readonly customer: CustomerResponse }
  | { readonly type: "goToStep"; readonly step: OrderStep }
  | { readonly type: "setQuantity"; readonly productId: number; readonly quantity: number }
  | { readonly type: "incrementQuantity"; readonly productId: number }
  | { readonly type: "decrementQuantity"; readonly productId: number }
  | { readonly type: "selectPaymentMethod"; readonly paymentMethodId: number | null }
  | {
      readonly type: "setApplyCashPrice";
      readonly applyCash: boolean;
      readonly defaultPriceMode: PriceMode;
    }
  | { readonly type: "setObservation"; readonly observation: string };

export const initialOrderDraft: OrderDraft = {
  step: "customer",
  customer: null,
  quantities: {},
  paymentMethodId: null,
  priceModeOverride: null,
  observation: "",
};

export function orderDraftReducer(draft: OrderDraft, action: OrderDraftAction): OrderDraft {
  switch (action.type) {
    case "selectCustomer":
      return { ...draft, customer: action.customer, step: "products" };
    case "goToStep":
      return { ...draft, step: reachableStep(draft, action.step) };
    case "setQuantity":
      return withQuantity(draft, action.productId, action.quantity);
    case "incrementQuantity":
      return withQuantity(draft, action.productId, quantityOf(draft, action.productId) + 1);
    case "decrementQuantity":
      return withQuantity(draft, action.productId, quantityOf(draft, action.productId) - 1);
    case "selectPaymentMethod":
      if (action.paymentMethodId === draft.paymentMethodId) return draft;
      return { ...draft, paymentMethodId: action.paymentMethodId, priceModeOverride: null };
    case "setApplyCashPrice": {
      const mode: PriceMode = action.applyCash ? "CASH" : "LIST";
      return { ...draft, priceModeOverride: mode === action.defaultPriceMode ? null : mode };
    }
    case "setObservation":
      return { ...draft, observation: action.observation };
  }
}

export function quantityOf(draft: OrderDraft, productId: number): number {
  return draft.quantities[productId] ?? 0;
}

/** Whether `step` can be shown: products need a customer, the summary needs a line too. */
export function canReachStep(draft: OrderDraft, step: OrderStep): boolean {
  switch (step) {
    case "customer":
      return true;
    case "products":
      return draft.customer !== null;
    case "summary":
      return draft.customer !== null && Object.keys(draft.quantities).length > 0;
  }
}

export function selectedPaymentMethod(
  draft: OrderDraft,
  paymentMethods: ReadonlyArray<PaymentMethodResponse>,
): PaymentMethodResponse | undefined {
  return paymentMethods.find((method) => method.id === draft.paymentMethodId);
}

export function effectivePriceMode(
  draft: OrderDraft,
  paymentMethods: ReadonlyArray<PaymentMethodResponse>,
): PriceMode {
  return (
    draft.priceModeOverride ??
    selectedPaymentMethod(draft, paymentMethods)?.defaultPriceMode ??
    "LIST"
  );
}

export interface DraftLine {
  readonly product: CatalogProductResponse;
  readonly quantity: number;
  readonly listUnitPriceCents: number;
}

/** Lines of the draft in catalog order; products without wholesale price are skipped. */
export function draftLines(
  draft: OrderDraft,
  products: ReadonlyArray<CatalogProductResponse>,
): DraftLine[] {
  return products.flatMap((product) => {
    const quantity = quantityOf(draft, product.id);
    if (quantity <= 0 || product.wholesalePriceCents === null) return [];
    return [{ product, quantity, listUnitPriceCents: product.wholesalePriceCents }];
  });
}

export interface DraftPreview extends OrderTotal<DraftLine> {
  /** Sum of the quantities of every line. */
  readonly itemCount: number;
}

/** Prices the draft with the shared pricing rules (default 10% surcharge; preview only). */
export function draftPreview(
  draft: OrderDraft,
  products: ReadonlyArray<CatalogProductResponse>,
  priceMode: PriceMode,
): DraftPreview {
  const lines = draftLines(draft, products);
  const total = orderTotal(lines, priceMode, DEFAULT_CASH_SURCHARGE_BPS);
  return { ...total, itemCount: lines.reduce((sum, line) => sum + line.quantity, 0) };
}

/**
 * The `POST /orders` body, or null while the draft lacks a customer, a payment method or lines.
 * `priceMode` is sent only for the manual exception; otherwise the server applies the method
 * default.
 */
export function toCreateOrderRequest(
  draft: OrderDraft,
  products: ReadonlyArray<CatalogProductResponse>,
): CreateOrderRequest | null {
  const items = draftLines(draft, products).map(({ product, quantity }) => ({
    productId: product.id,
    quantity,
  }));
  if (draft.customer === null || draft.paymentMethodId === null || items.length === 0) {
    return null;
  }
  const observation = draft.observation.trim();
  return {
    customerId: draft.customer.id,
    paymentMethodId: draft.paymentMethodId,
    ...(draft.priceModeOverride === null ? {} : { priceMode: draft.priceModeOverride }),
    ...(observation === "" ? {} : { observation }),
    items,
  };
}

function reachableStep(draft: OrderDraft, step: OrderStep): OrderStep {
  const index = ORDER_STEPS.indexOf(step);
  for (let candidate = index; candidate > 0; candidate -= 1) {
    const target = ORDER_STEPS[candidate];
    if (target && canReachStep(draft, target)) return target;
  }
  return "customer";
}

function withQuantity(draft: OrderDraft, productId: number, quantity: number): OrderDraft {
  const clamped = Number.isFinite(quantity)
    ? Math.min(Math.max(Math.trunc(quantity), 0), MAX_ITEM_QUANTITY)
    : 0;
  const quantities = { ...draft.quantities };
  if (clamped > 0) quantities[productId] = clamped;
  else delete quantities[productId];
  return { ...draft, quantities };
}
