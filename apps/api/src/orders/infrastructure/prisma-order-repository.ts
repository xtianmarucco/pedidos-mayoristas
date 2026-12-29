import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import type {
  CreateOrderStore,
  IdempotentOrder,
  OrderCustomer,
  OrderPage,
  OrderProduct,
  OrderRepository,
  ReservedOrderNumber,
} from "../application/order-repository.js";
import {
  DuplicateIdempotencyKeyError,
  type NewOrder,
  type Order,
  type OrderSummary,
} from "../domain/order.js";

/** Unique index on `orders.idempotencyKey` (migration `order_idempotency_key`). */
const IDEMPOTENCY_KEY_INDEX = "orders_idempotencyKey_key";

/** The business profile is a single row (CHECK `business_profile_singleton_check`). */
const BUSINESS_PROFILE_ID = 1;

const paymentMethodSelect = { select: { id: true, code: true, name: true } } as const;

const summarySelect = {
  id: true,
  number: true,
  issuedAt: true,
  customerName: true,
  paymentMethod: paymentMethodSelect,
  priceMode: true,
  totalCents: true,
  fulfillmentStatus: true,
  paymentStatus: true,
} satisfies Prisma.OrderSelect;

const orderSelect = {
  ...summarySelect,
  customerId: true,
  customerAddress: true,
  localityName: true,
  postalCode: true,
  priceListId: true,
  observation: true,
  items: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: {
      id: true,
      productId: true,
      productCode: true,
      productName: true,
      quantity: true,
      listUnitPriceCents: true,
      unitPriceCents: true,
      lineTotalCents: true,
    },
  },
} satisfies Prisma.OrderSelect;

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaClient) {}

  transaction<T>(work: (store: CreateOrderStore) => Promise<T>): Promise<T> {
    // Concurrent creations queue on the business profile row lock, so allow some waiting.
    return this.prisma.$transaction((tx) => work(new PrismaCreateOrderStore(tx)), {
      maxWait: 10_000,
      timeout: 15_000,
    });
  }

  list({ limit, offset }: OrderPage): Promise<OrderSummary[]> {
    return this.prisma.order.findMany({
      orderBy: [{ issuedAt: "desc" }, { number: "desc" }],
      skip: offset,
      take: limit,
      select: summarySelect,
    });
  }

  findById(id: number): Promise<Order | null> {
    return this.prisma.order.findUnique({ where: { id }, select: orderSelect });
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<IdempotentOrder | null> {
    const found = await this.prisma.order.findUnique({
      where: { idempotencyKey },
      select: { ...orderSelect, requestHash: true },
    });
    if (!found) return null;
    const { requestHash, ...order } = found;
    return { order, requestHash };
  }
}

class PrismaCreateOrderStore implements CreateOrderStore {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  async findCustomer(id: number): Promise<OrderCustomer | null> {
    const customer = await this.tx.customer.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        address: true,
        archivedAt: true,
        locality: { select: { name: true, postalCode: true } },
      },
    });
    if (!customer) return null;
    return {
      id: customer.id,
      name: customer.name,
      address: customer.address,
      localityName: customer.locality?.name ?? null,
      postalCode: customer.locality?.postalCode ?? null,
      archived: customer.archivedAt !== null,
    };
  }

  findPaymentMethod(id: number) {
    return this.tx.paymentMethod.findUnique({
      where: { id },
      select: { id: true, code: true, name: true, defaultPriceMode: true },
    });
  }

  async findActivePriceListId(): Promise<number | null> {
    const priceList = await this.tx.priceList.findFirst({
      where: { isActive: true },
      orderBy: [{ validFrom: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    return priceList?.id ?? null;
  }

  async findProducts(ids: ReadonlyArray<number>, priceListId: number): Promise<OrderProduct[]> {
    const products = await this.tx.product.findMany({
      where: { id: { in: [...ids] } },
      select: {
        id: true,
        code: true,
        name: true,
        archivedAt: true,
        priceListItems: { where: { priceListId }, select: { wholesalePriceCents: true } },
      },
    });
    return products.map((product) => ({
      id: product.id,
      code: product.code,
      name: product.name,
      archived: product.archivedAt !== null,
      wholesalePriceCents: product.priceListItems[0]?.wholesalePriceCents ?? null,
    }));
  }

  /**
   * One `UPDATE ... SET "nextOrderNumber" = "nextOrderNumber" + 1 ... RETURNING`: the increment
   * is computed by PostgreSQL on the latest committed value and the row stays locked until the
   * transaction ends, so concurrent orders get distinct, consecutive numbers and a rollback
   * releases the number.
   */
  async reserveOrderNumber(): Promise<ReservedOrderNumber> {
    const profile = await this.tx.businessProfile.update({
      where: { id: BUSINESS_PROFILE_ID },
      data: { nextOrderNumber: { increment: 1 } },
      select: { nextOrderNumber: true, cashSurchargeBps: true },
    });
    return { number: profile.nextOrderNumber - 1, cashSurchargeBps: profile.cashSurchargeBps };
  }

  /**
   * A concurrent request with the same key blocks on the unique index until the other transaction
   * ends, then fails with P2002 here; it is reported as `DuplicateIdempotencyKeyError` and the
   * transaction rolls back, giving its reserved number back.
   */
  async insert(order: NewOrder): Promise<Order> {
    const { items, ...fields } = order;
    try {
      return await this.tx.order.create({
        data: { ...fields, items: { create: [...items] } },
        select: orderSelect,
      });
    } catch (error) {
      if (isIdempotencyKeyViolation(error)) {
        throw new DuplicateIdempotencyKeyError(order.idempotencyKey);
      }
      throw error;
    }
  }
}

/**
 * P2002 on `orders.idempotencyKey`. With the `pg` driver adapter the violated index is reported in
 * `meta.driverAdapterError.cause.constraint` instead of `meta.target`; both shapes are accepted.
 */
function isIdempotencyKeyViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return false;
  }
  const meta = error.meta as
    | {
        target?: unknown;
        driverAdapterError?: {
          cause?: { constraint?: { index?: unknown; fields?: unknown } };
        };
      }
    | undefined;
  const constraint = meta?.driverAdapterError?.cause?.constraint;
  const names = [meta?.target, constraint?.index, constraint?.fields].flat();
  return names.some((name) => name === "idempotencyKey" || name === IDEMPOTENCY_KEY_INDEX);
}
