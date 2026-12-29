import { describe, expect, it } from "vitest";

import { kioscoOne, paymentMethods, products } from "../../../test/fixtures";
import {
  draftLines,
  draftPreview,
  effectivePriceMode,
  initialOrderDraft,
  orderDraftReducer,
  toCreateOrderRequest,
  type OrderDraft,
  type OrderDraftAction,
} from "./order-draft";

const [cash, currentAccount] = paymentMethods as [
  (typeof paymentMethods)[number],
  (typeof paymentMethods)[number],
];

function apply(...actions: OrderDraftAction[]): OrderDraft {
  return actions.reduce(orderDraftReducer, initialOrderDraft);
}

describe("orderDraftReducer", () => {
  it("starts on the customer step with an empty draft", () => {
    expect(initialOrderDraft).toEqual({
      step: "customer",
      customer: null,
      quantities: {},
      paymentMethodId: null,
      priceModeOverride: null,
      observation: "",
    });
  });

  it("selecting a customer stores it and advances to products", () => {
    const draft = apply({ type: "selectCustomer", customer: kioscoOne });
    expect(draft.customer).toEqual(kioscoOne);
    expect(draft.step).toBe("products");
  });

  it("adds, removes and sets quantities; zero removes the line", () => {
    let draft = apply(
      { type: "incrementQuantity", productId: 11 },
      { type: "incrementQuantity", productId: 11 },
      { type: "setQuantity", productId: 21, quantity: 5 },
    );
    expect(draft.quantities).toEqual({ 11: 2, 21: 5 });

    draft = [
      { type: "decrementQuantity", productId: 11 } as const,
      { type: "setQuantity", productId: 21, quantity: 0 } as const,
      { type: "decrementQuantity", productId: 11 } as const,
      { type: "decrementQuantity", productId: 11 } as const,
    ].reduce(orderDraftReducer, draft);
    expect(draft.quantities).toEqual({});
  });

  it("clamps quantities to whole numbers between 0 and the API maximum", () => {
    expect(apply({ type: "setQuantity", productId: 11, quantity: 2.7 }).quantities).toEqual({
      11: 2,
    });
    expect(apply({ type: "setQuantity", productId: 11, quantity: -3 }).quantities).toEqual({});
    expect(apply({ type: "setQuantity", productId: 11, quantity: 99_999 }).quantities).toEqual({
      11: 10_000,
    });
    expect(apply({ type: "setQuantity", productId: 11, quantity: Number.NaN }).quantities).toEqual(
      {},
    );
  });

  it("only moves to a step whose prerequisites are met", () => {
    expect(apply({ type: "goToStep", step: "summary" }).step).toBe("customer");
    const withCustomer = apply(
      { type: "selectCustomer", customer: kioscoOne },
      { type: "goToStep", step: "summary" },
    );
    expect(withCustomer.step).toBe("products");
    const ready = orderDraftReducer(
      orderDraftReducer(withCustomer, { type: "incrementQuantity", productId: 11 }),
      { type: "goToStep", step: "summary" },
    );
    expect(ready.step).toBe("summary");
    expect(orderDraftReducer(ready, { type: "goToStep", step: "customer" }).step).toBe("customer");
  });
});

describe("price mode", () => {
  it("follows the payment method default when there is no manual override", () => {
    const draft = apply({ type: "selectPaymentMethod", paymentMethodId: cash.id });
    expect(effectivePriceMode(draft, paymentMethods)).toBe("CASH");
    const other = apply({ type: "selectPaymentMethod", paymentMethodId: currentAccount.id });
    expect(effectivePriceMode(other, paymentMethods)).toBe("LIST");
  });

  it("uses list prices while no payment method is selected", () => {
    expect(effectivePriceMode(initialOrderDraft, paymentMethods)).toBe("LIST");
  });

  it("keeps a manual cash price on a current-account order", () => {
    const draft = apply(
      { type: "selectPaymentMethod", paymentMethodId: currentAccount.id },
      { type: "setApplyCashPrice", applyCash: true, defaultPriceMode: "LIST" },
    );
    expect(draft.priceModeOverride).toBe("CASH");
    expect(effectivePriceMode(draft, paymentMethods)).toBe("CASH");
  });

  it("drops an override that equals the method default", () => {
    const draft = apply(
      { type: "selectPaymentMethod", paymentMethodId: cash.id },
      { type: "setApplyCashPrice", applyCash: false, defaultPriceMode: "CASH" },
      { type: "setApplyCashPrice", applyCash: true, defaultPriceMode: "CASH" },
    );
    expect(draft.priceModeOverride).toBeNull();
  });

  it("resets the manual override when the payment method changes", () => {
    const overridden = apply(
      { type: "selectPaymentMethod", paymentMethodId: currentAccount.id },
      { type: "setApplyCashPrice", applyCash: true, defaultPriceMode: "LIST" },
    );
    const sameMethod = orderDraftReducer(overridden, {
      type: "selectPaymentMethod",
      paymentMethodId: currentAccount.id,
    });
    expect(sameMethod.priceModeOverride).toBe("CASH");

    const changed = orderDraftReducer(overridden, {
      type: "selectPaymentMethod",
      paymentMethodId: cash.id,
    });
    expect(changed.priceModeOverride).toBeNull();
    expect(effectivePriceMode(changed, paymentMethods)).toBe("CASH");
  });
});

describe("draft lines and preview", () => {
  const draft = apply(
    { type: "setQuantity", productId: 21, quantity: 1 },
    { type: "setQuantity", productId: 11, quantity: 2 },
    // Products without wholesale price never become lines.
    { type: "setQuantity", productId: 22, quantity: 4 },
  );

  it("keeps catalog order and skips products without wholesale price", () => {
    expect(draftLines(draft, products).map((line) => [line.product.id, line.quantity])).toEqual([
      [11, 2],
      [21, 1],
    ]);
  });

  it("prices the preview with the shared pricing rules", () => {
    expect(draftPreview(draft, products, "LIST")).toMatchObject({
      itemCount: 3,
      totalCents: 4_400_000,
    });
    const cashPreview = draftPreview(draft, products, "CASH");
    expect(cashPreview.totalCents).toBe(4_000_000);
    expect(cashPreview.lines[0]).toMatchObject({
      unitPriceCents: 1_000_000,
      lineTotalCents: 2_000_000,
    });
  });
});

describe("toCreateOrderRequest", () => {
  const base = apply(
    { type: "selectCustomer", customer: kioscoOne },
    { type: "setQuantity", productId: 11, quantity: 2 },
    { type: "setQuantity", productId: 21, quantity: 1 },
  );

  it("omits priceMode when the method default applies and trims the observation", () => {
    const draft = [
      { type: "selectPaymentMethod", paymentMethodId: cash.id } as const,
      { type: "setObservation", observation: "  Entregar temprano  " } as const,
    ].reduce(orderDraftReducer, base);

    expect(toCreateOrderRequest(draft, products)).toEqual({
      customerId: kioscoOne.id,
      paymentMethodId: cash.id,
      observation: "Entregar temprano",
      items: [
        { productId: 11, quantity: 2 },
        { productId: 21, quantity: 1 },
      ],
    });
  });

  it("sends the manual exception as priceMode", () => {
    const draft = [
      { type: "selectPaymentMethod", paymentMethodId: currentAccount.id } as const,
      { type: "setApplyCashPrice", applyCash: true, defaultPriceMode: "LIST" } as const,
    ].reduce(orderDraftReducer, base);

    expect(toCreateOrderRequest(draft, products)).toEqual({
      customerId: kioscoOne.id,
      paymentMethodId: currentAccount.id,
      priceMode: "CASH",
      items: [
        { productId: 11, quantity: 2 },
        { productId: 21, quantity: 1 },
      ],
    });
  });

  it("returns null while the draft is incomplete", () => {
    expect(toCreateOrderRequest(base, products)).toBeNull();
    expect(toCreateOrderRequest(initialOrderDraft, products)).toBeNull();
  });
});
