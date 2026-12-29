import type { PaymentMethod } from "../../payment-methods/domain/payment-method.js";
import type { NewOrder, Order, OrderSummary } from "../domain/order.js";

/** Customer data an order needs: what is validated and what is snapshotted. */
export interface OrderCustomer {
  readonly id: number;
  readonly name: string;
  readonly address: string | null;
  readonly localityName: string | null;
  readonly postalCode: string | null;
  readonly archived: boolean;
}

/** A product as seen by an order: snapshot fields plus its wholesale price in a price list. */
export interface OrderProduct {
  readonly id: number;
  readonly code: string | null;
  readonly name: string;
  readonly archived: boolean;
  /** Wholesale list price (cents) in the requested price list; null when it has none. */
  readonly wholesalePriceCents: number | null;
}

export interface ReservedOrderNumber {
  readonly number: number;
  /** Cash surcharge (basis points) from the business profile, read in the same statement. */
  readonly cashSurchargeBps: number;
}

/** Operations available while creating an order, all inside one database transaction. */
export interface CreateOrderStore {
  findCustomer(id: number): Promise<OrderCustomer | null>;
  findPaymentMethod(id: number): Promise<PaymentMethod | null>;
  findActivePriceListId(): Promise<number | null>;
  /** The requested products that exist (archived ones included), priced with `priceListId`. */
  findProducts(ids: ReadonlyArray<number>, priceListId: number): Promise<OrderProduct[]>;
  /**
   * Takes the next order number and increments the counter atomically. The counter row stays
   * locked until the transaction ends, and a rollback gives the number back.
   */
  reserveOrderNumber(): Promise<ReservedOrderNumber>;
  /** Throws `DuplicateIdempotencyKeyError` when another order already holds the key. */
  insert(order: NewOrder): Promise<Order>;
}

/** An order found by its idempotency key, with the hash of the request that created it. */
export interface IdempotentOrder {
  readonly order: Order;
  /** Null only for rows written without a hash, which never match a retry. */
  readonly requestHash: string | null;
}

export interface OrderPage {
  readonly limit: number;
  readonly offset: number;
}

export interface OrderRepository {
  /** Runs `work` in one database transaction: everything commits or rolls back together. */
  transaction<T>(work: (store: CreateOrderStore) => Promise<T>): Promise<T>;
  /** Orders newest first (issue date, then number, descending). */
  list(page: OrderPage): Promise<OrderSummary[]>;
  findById(id: number): Promise<Order | null>;
  /** The committed order created with `idempotencyKey`, if any. */
  findByIdempotencyKey(idempotencyKey: string): Promise<IdempotentOrder | null>;
}
