import { MAX_DB_INT, orderTotal, type PriceMode } from "@pedidos/shared";

import { BusinessRuleError } from "../../common/errors.js";
import { DuplicateIdempotencyKeyError, type Order, type OrderSeller } from "../domain/order.js";
import { createOrderRequestHash } from "./create-order-request-hash.js";
import type {
  CreateOrderStore,
  IdempotentOrder,
  OrderProduct,
  OrderRepository,
} from "./order-repository.js";

export interface CreateOrderInput {
  readonly customerId: number;
  readonly paymentMethodId: number;
  /** Manual exception; when omitted the payment method's default price mode applies. */
  readonly priceMode?: PriceMode | undefined;
  readonly observation?: string | undefined;
  readonly items: ReadonlyArray<{ readonly productId: number; readonly quantity: number }>;
}

export interface CreateOrderResult {
  readonly order: Order;
  /** True when the key had already created this order: nothing was created now. */
  readonly replayed: boolean;
}

/**
 * Creates an order priced on the server with the active price list. Validation, numbering and
 * insertion run in one transaction, so a rejected order never consumes a number.
 *
 * Idempotency: the client sends one key per order attempt. A key that already created an order
 * with the same request returns that order (`replayed`) without creating anything or taking a
 * number; the same key with another request is rejected (`IDEMPOTENCY_KEY_REUSED`). The lookup
 * avoids the work for plain retries, and the unique key in the store arbitrates concurrent ones:
 * the losing transaction rolls back (returning its number) and the winner is replayed.
 */
export class CreateOrder {
  constructor(private readonly orders: OrderRepository) {}

  /**
   * `seller` is the logged-in user, snapshotted on the order; null while sessions are optional
   * and the request has none. A replay returns the original order whatever the seller.
   */
  async execute(
    input: CreateOrderInput,
    idempotencyKey: string,
    seller: OrderSeller | null = null,
  ): Promise<CreateOrderResult> {
    assertItems(input.items);
    const requestHash = createOrderRequestHash(input);

    const existing = await this.orders.findByIdempotencyKey(idempotencyKey);
    if (existing) return replay(existing, requestHash);

    try {
      const order = await this.orders.transaction((store) =>
        this.create(store, input, seller, { idempotencyKey, requestHash }),
      );
      return { order, replayed: false };
    } catch (error) {
      if (!(error instanceof DuplicateIdempotencyKeyError)) throw error;
      const winner = await this.orders.findByIdempotencyKey(idempotencyKey);
      if (!winner) throw error;
      return replay(winner, requestHash);
    }
  }

  private async create(
    store: CreateOrderStore,
    input: CreateOrderInput,
    seller: OrderSeller | null,
    idempotency: { readonly idempotencyKey: string; readonly requestHash: string },
  ): Promise<Order> {
    const customer = await store.findCustomer(input.customerId);
    if (!customer || customer.archived) {
      throw new BusinessRuleError(
        "CUSTOMER_UNAVAILABLE",
        `Customer ${input.customerId} does not exist or is archived`,
        { customerId: input.customerId },
      );
    }

    const paymentMethod = await store.findPaymentMethod(input.paymentMethodId);
    if (!paymentMethod) {
      throw new BusinessRuleError(
        "PAYMENT_METHOD_NOT_FOUND",
        `Payment method ${input.paymentMethodId} does not exist`,
        { paymentMethodId: input.paymentMethodId },
      );
    }

    const priceListId = await store.findActivePriceListId();
    if (priceListId === null) {
      throw new BusinessRuleError("NO_ACTIVE_PRICE_LIST", "There is no active price list");
    }

    const productIds = input.items.map(({ productId }) => productId);
    const products = await store.findProducts(productIds, priceListId);
    const pricedProducts = requirePricedProducts(productIds, products);

    const priceMode = input.priceMode ?? paymentMethod.defaultPriceMode;
    const { number, cashSurchargeBps } = await store.reserveOrderNumber();
    const { lines, totalCents } = orderTotal(
      input.items.map(({ productId, quantity }, sortOrder) => {
        const product = pricedProducts.get(productId)!;
        return { product, quantity, sortOrder, listUnitPriceCents: product.wholesalePriceCents };
      }),
      priceMode,
      cashSurchargeBps,
    );
    if (totalCents > MAX_DB_INT) {
      throw new BusinessRuleError("ORDER_TOTAL_TOO_LARGE", "The order total is too large");
    }

    return store.insert({
      number,
      customerId: customer.id,
      customerName: customer.name,
      customerAddress: customer.address,
      localityName: customer.localityName,
      postalCode: customer.postalCode,
      priceListId,
      paymentMethodId: paymentMethod.id,
      priceMode,
      observation: input.observation?.trim() || null,
      totalCents,
      items: lines.map(({ product, ...line }) => ({
        productId: product.id,
        productCode: product.code,
        productName: product.name,
        quantity: line.quantity,
        listUnitPriceCents: line.listUnitPriceCents,
        unitPriceCents: line.unitPriceCents,
        lineTotalCents: line.lineTotalCents,
        sortOrder: line.sortOrder,
      })),
      createdByUserId: seller?.id ?? null,
      sellerName: seller?.name ?? null,
      ...idempotency,
    });
  }
}

function replay(existing: IdempotentOrder, requestHash: string): CreateOrderResult {
  if (existing.requestHash !== requestHash) {
    throw new BusinessRuleError(
      "IDEMPOTENCY_KEY_REUSED",
      "The idempotency key was already used for a different order request",
      { orderId: existing.order.id },
    );
  }
  return { order: existing.order, replayed: true };
}

function assertItems(items: CreateOrderInput["items"]): void {
  if (items.length === 0) {
    throw new BusinessRuleError("EMPTY_ORDER", "An order needs at least one item");
  }
  const productIds = items.map(({ productId }) => productId);
  const duplicates = productIds.filter((id, index) => productIds.indexOf(id) !== index);
  if (duplicates.length > 0) {
    throw new BusinessRuleError("DUPLICATE_PRODUCT", "A product may appear only once per order", {
      productIds: [...new Set(duplicates)],
    });
  }
}

type PricedProduct = OrderProduct & { readonly wholesalePriceCents: number };

/** Every requested product must exist, be active and have a wholesale price. */
function requirePricedProducts(
  productIds: ReadonlyArray<number>,
  products: ReadonlyArray<OrderProduct>,
): Map<number, PricedProduct> {
  const byId = new Map(products.map((product) => [product.id, product]));

  const unavailable = productIds.filter((id) => {
    const product = byId.get(id);
    return !product || product.archived;
  });
  if (unavailable.length > 0) {
    throw new BusinessRuleError(
      "PRODUCT_UNAVAILABLE",
      "Some products do not exist or are archived",
      { productIds: unavailable },
    );
  }

  const priced = new Map<number, PricedProduct>();
  const withoutPrice: number[] = [];
  for (const id of productIds) {
    const product = byId.get(id)!;
    if (product.wholesalePriceCents === null) withoutPrice.push(id);
    else priced.set(id, { ...product, wholesalePriceCents: product.wholesalePriceCents });
  }
  if (withoutPrice.length > 0) {
    throw new BusinessRuleError(
      "PRODUCT_WITHOUT_PRICE",
      "Some products have no wholesale price in the active price list",
      { productIds: withoutPrice },
    );
  }
  return priced;
}
