/**
 * In-memory implementations of the application ports for unit and HTTP tests. Excluded from the
 * production build (`tsconfig.build.json`).
 */
import type { AppDependencies } from "../app.js";
import type { BusinessProfileRepository } from "../business-profile/application/business-profile-repository.js";
import type { BusinessProfile } from "../business-profile/domain/business-profile.js";
import type {
  CustomerRepository,
  CustomerSearch,
} from "../customers/application/customer-repository.js";
import type { Customer } from "../customers/domain/customer.js";
import type { PaymentMethodRepository } from "../payment-methods/application/payment-method-repository.js";
import type { PaymentMethod } from "../payment-methods/domain/payment-method.js";
import type { ProductCatalogRepository } from "../products/application/product-catalog-repository.js";
import type { CatalogProduct, PriceList } from "../products/domain/product.js";
import type {
  CreateOrderStore,
  IdempotentOrder,
  OrderCustomer,
  OrderPage,
  OrderProduct,
  OrderRepository,
  ReservedOrderNumber,
} from "../orders/application/order-repository.js";
import {
  DuplicateIdempotencyKeyError,
  type NewOrder,
  type Order,
  type OrderSummary,
} from "../orders/domain/order.js";

export const GRIDO_BARRANQUERAS: BusinessProfile = {
  name: "GRIDO BARRANQUERAS",
  address: "AV CASTELLI 4140",
  logoUrl: null,
};

export class InMemoryBusinessProfileRepository implements BusinessProfileRepository {
  constructor(private readonly profile: BusinessProfile | null = GRIDO_BARRANQUERAS) {}

  async find(): Promise<BusinessProfile | null> {
    return this.profile;
  }
}

export class InMemoryCustomerRepository implements CustomerRepository {
  readonly searches: CustomerSearch[] = [];

  constructor(private readonly customers: Customer[] = []) {}

  async search(criteria: CustomerSearch): Promise<Customer[]> {
    this.searches.push(criteria);
    const text = criteria.text?.toLowerCase();
    return this.customers
      .filter(
        (customer) =>
          !text ||
          customer.name.toLowerCase().includes(text) ||
          (customer.address ?? "").toLowerCase().includes(text),
      )
      .slice(0, criteria.limit);
  }
}

export class InMemoryProductCatalogRepository implements ProductCatalogRepository {
  constructor(
    private readonly priceList: PriceList | null = null,
    private readonly products: CatalogProduct[] = [],
  ) {}

  async findActivePriceList(): Promise<PriceList | null> {
    return this.priceList;
  }

  async listProducts(): Promise<CatalogProduct[]> {
    return this.products;
  }
}

export const CASH_PAYMENT_METHOD: PaymentMethod = {
  id: 1,
  code: "CASH",
  name: "Contado efectivo",
  defaultPriceMode: "CASH",
};

export const CURRENT_ACCOUNT_PAYMENT_METHOD: PaymentMethod = {
  id: 2,
  code: "CURRENT_ACCOUNT",
  name: "Cuenta corriente",
  defaultPriceMode: "LIST",
};

export class InMemoryPaymentMethodRepository implements PaymentMethodRepository {
  constructor(
    readonly paymentMethods: PaymentMethod[] = [
      CASH_PAYMENT_METHOD,
      CURRENT_ACCOUNT_PAYMENT_METHOD,
    ],
  ) {}

  async list(): Promise<PaymentMethod[]> {
    return this.paymentMethods;
  }
}

export interface InMemoryOrderState {
  customers: OrderCustomer[];
  paymentMethods: PaymentMethod[];
  activePriceListId: number | null;
  /** Products with their wholesale price in the active price list. */
  products: OrderProduct[];
  nextOrderNumber: number;
  cashSurchargeBps: number;
  orders: Order[];
  /** Idempotency key and request hash per stored order id (a unique key, like the database). */
  idempotency: Array<{ key: string; orderId: number; requestHash: string }>;
}

/**
 * Order repository over plain arrays. `transaction` restores the counter and the stored orders
 * when the work throws, like a database rollback.
 */
export class InMemoryOrderRepository implements OrderRepository {
  readonly state: InMemoryOrderState;

  constructor(state: Partial<InMemoryOrderState> = {}) {
    this.state = {
      customers: [],
      paymentMethods: [CASH_PAYMENT_METHOD, CURRENT_ACCOUNT_PAYMENT_METHOD],
      activePriceListId: null,
      products: [],
      nextOrderNumber: 1,
      cashSurchargeBps: 1000,
      orders: [],
      idempotency: [],
      ...state,
    };
  }

  async transaction<T>(work: (store: CreateOrderStore) => Promise<T>): Promise<T> {
    const { nextOrderNumber, orders, idempotency } = this.state;
    try {
      return await work(this.store());
    } catch (error) {
      this.state.nextOrderNumber = nextOrderNumber;
      this.state.orders = orders;
      this.state.idempotency = idempotency;
      throw error;
    }
  }

  async list({ limit, offset }: OrderPage): Promise<OrderSummary[]> {
    return [...this.state.orders]
      .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime() || b.number - a.number)
      .slice(offset, offset + limit);
  }

  async findById(id: number): Promise<Order | null> {
    return this.state.orders.find((order) => order.id === id) ?? null;
  }

  async findByIdempotencyKey(key: string): Promise<IdempotentOrder | null> {
    const entry = this.state.idempotency.find((candidate) => candidate.key === key);
    const order = entry && (await this.findById(entry.orderId));
    return entry && order ? { order, requestHash: entry.requestHash } : null;
  }

  private store(): CreateOrderStore {
    const state = this.state;
    return {
      findCustomer: async (id) => state.customers.find((customer) => customer.id === id) ?? null,
      findPaymentMethod: async (id) =>
        state.paymentMethods.find((method) => method.id === id) ?? null,
      findActivePriceListId: async () => state.activePriceListId,
      findProducts: async (ids) => state.products.filter((product) => ids.includes(product.id)),
      reserveOrderNumber: async (): Promise<ReservedOrderNumber> => ({
        number: state.nextOrderNumber++,
        cashSurchargeBps: state.cashSurchargeBps,
      }),
      insert: async (order: NewOrder): Promise<Order> => {
        const paymentMethod = state.paymentMethods.find(({ id }) => id === order.paymentMethodId);
        if (!paymentMethod) throw new Error(`Unknown payment method ${order.paymentMethodId}`);
        if (state.idempotency.some(({ key }) => key === order.idempotencyKey)) {
          throw new DuplicateIdempotencyKeyError(order.idempotencyKey);
        }
        const saved: Order = {
          id: state.orders.length + 1,
          number: order.number,
          issuedAt: new Date(),
          customerId: order.customerId,
          customerName: order.customerName,
          customerAddress: order.customerAddress,
          localityName: order.localityName,
          postalCode: order.postalCode,
          priceListId: order.priceListId,
          paymentMethod: {
            id: paymentMethod.id,
            code: paymentMethod.code,
            name: paymentMethod.name,
          },
          priceMode: order.priceMode,
          fulfillmentStatus: "PENDING",
          paymentStatus: "UNPAID",
          observation: order.observation,
          totalCents: order.totalCents,
          items: [...order.items]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((item, index) => ({
              id: index + 1,
              productId: item.productId,
              productCode: item.productCode,
              productName: item.productName,
              quantity: item.quantity,
              listUnitPriceCents: item.listUnitPriceCents,
              unitPriceCents: item.unitPriceCents,
              lineTotalCents: item.lineTotalCents,
            })),
        };
        state.orders = [...state.orders, saved];
        state.idempotency = [
          ...state.idempotency,
          { key: order.idempotencyKey, orderId: saved.id, requestHash: order.requestHash },
        ];
        return saved;
      },
    };
  }
}

/** Dependencies backed by in-memory ports; pass `overrides` to control one of them. */
export function createTestDependencies(overrides: Partial<AppDependencies> = {}): {
  -readonly [K in keyof AppDependencies]: AppDependencies[K];
} {
  return {
    businessProfile: new InMemoryBusinessProfileRepository(),
    customers: new InMemoryCustomerRepository(),
    products: new InMemoryProductCatalogRepository(),
    paymentMethods: new InMemoryPaymentMethodRepository(),
    orders: new InMemoryOrderRepository(),
    ...overrides,
  };
}
