/**
 * In-memory implementations of the application ports for unit and HTTP tests. Excluded from the
 * production build (`tsconfig.build.json`).
 */
import type { AppDependencies } from "../app.js";
import type {
  CustomerRepository,
  CustomerSearch,
} from "../customers/application/customer-repository.js";
import type { Customer } from "../customers/domain/customer.js";
import type { PaymentMethodRepository } from "../payment-methods/application/payment-method-repository.js";
import type { PaymentMethod } from "../payment-methods/domain/payment-method.js";
import type { ProductCatalogRepository } from "../products/application/product-catalog-repository.js";
import type { CatalogProduct, PriceList } from "../products/domain/product.js";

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

/** Dependencies backed by in-memory ports; pass `overrides` to control one of them. */
export function createTestDependencies(overrides: Partial<AppDependencies> = {}): {
  -readonly [K in keyof AppDependencies]: AppDependencies[K];
} {
  return {
    customers: new InMemoryCustomerRepository(),
    products: new InMemoryProductCatalogRepository(),
    paymentMethods: new InMemoryPaymentMethodRepository(),
    ...overrides,
  };
}
