/**
 * In-memory implementations of the application ports for unit and HTTP tests. Excluded from the
 * production build (`tsconfig.build.json`).
 */
import type { AppDependencies } from "../app.js";
import type {
  AuthRepository,
  NewSession,
  StoredSession,
  UserCredentials,
} from "../auth/application/auth-repository.js";
import type { PasswordHasher } from "../auth/application/password-hasher.js";
import type { AuthenticatedUser } from "../auth/domain/authenticated-user.js";
import type {
  NewUserAccount,
  UserAccountChanges,
  UserAccountStore,
  UserRepository,
} from "../users/application/user-repository.js";
import { DuplicateEmailError, type UserAccount } from "../users/domain/user-account.js";
import type { BusinessProfileRepository } from "../business-profile/application/business-profile-repository.js";
import type { BusinessProfile } from "../business-profile/domain/business-profile.js";
import type {
  CustomerPage,
  CustomerRepository,
  CustomerSearch,
} from "../customers/application/customer-repository.js";
import type { Customer, CustomerChanges, CustomerFields } from "../customers/domain/customer.js";
import type { LocalityRepository } from "../localities/application/locality-repository.js";
import type { Locality } from "../localities/domain/locality.js";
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

export class InMemoryLocalityRepository implements LocalityRepository {
  constructor(readonly localities: Locality[] = []) {}

  async list(): Promise<Locality[]> {
    return [...this.localities].sort((a, b) => a.name.localeCompare(b.name));
  }

  async exists(id: number): Promise<boolean> {
    return this.localities.some((locality) => locality.id === id);
  }

  find(id: number | null): Locality | null {
    return this.localities.find((locality) => locality.id === id) ?? null;
  }
}

/**
 * Customers over a plain array. Keeps the given order (tests list them by name); new customers
 * get the next id and resolve their locality from `localities`.
 */
export class InMemoryCustomerRepository implements CustomerRepository {
  readonly searches: CustomerSearch[] = [];

  constructor(
    public customers: Customer[] = [],
    private localities = new InMemoryLocalityRepository(),
  ) {}

  /** Shares the locality list with the app's locality repository. */
  useLocalities(localities: InMemoryLocalityRepository): void {
    this.localities = localities;
  }

  async search(criteria: CustomerSearch): Promise<CustomerPage> {
    this.searches.push(criteria);
    const text = criteria.text?.toLowerCase();
    const matching = this.customers.filter(
      (customer) =>
        (criteria.status === "all" ||
          (criteria.status === "archived") === (customer.archivedAt !== null)) &&
        (!text ||
          customer.name.toLowerCase().includes(text) ||
          (customer.address ?? "").toLowerCase().includes(text)),
    );
    return {
      customers: matching.slice(criteria.offset, criteria.offset + criteria.limit),
      total: matching.length,
    };
  }

  async findById(id: number): Promise<Customer | null> {
    return this.customers.find((customer) => customer.id === id) ?? null;
  }

  async create({ localityId, ...fields }: CustomerFields): Promise<Customer> {
    const customer: Customer = {
      id: Math.max(0, ...this.customers.map(({ id }) => id)) + 1,
      ...fields,
      locality: this.localities.find(localityId),
      archivedAt: null,
    };
    this.customers = [...this.customers, customer];
    return customer;
  }

  async update(id: number, { localityId, ...changes }: CustomerChanges): Promise<Customer> {
    return this.replace(id, (customer) => ({
      ...customer,
      ...changes,
      ...(localityId !== undefined && { locality: this.localities.find(localityId) }),
    }));
  }

  async setArchivedAt(id: number, archivedAt: Date | null): Promise<Customer> {
    return this.replace(id, (customer) => ({ ...customer, archivedAt }));
  }

  private replace(id: number, change: (customer: Customer) => Customer): Customer {
    const current = this.customers.find((customer) => customer.id === id);
    if (!current) throw new Error(`Unknown customer ${id}`);
    const updated = change(current);
    this.customers = this.customers.map((customer) => (customer.id === id ? updated : customer));
    return updated;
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
          createdByUserId: order.createdByUserId,
          sellerName: order.sellerName,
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

/** Readable stand-in for argon2: fast and deterministic, for tests only. */
export class FakePasswordHasher implements PasswordHasher {
  /** Password checks that reached the hasher, so tests can see what throttling let through. */
  verifications = 0;

  async hash(password: string): Promise<string> {
    return `fake-hash:${password}`;
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    this.verifications += 1;
    return passwordHash === `fake-hash:${password}`;
  }
}

export interface StoredUser {
  id: number;
  email: string;
  name: string;
  role: AuthenticatedUser["role"];
  passwordHash: string;
  mustChangePassword: boolean;
  deactivatedAt: Date | null;
  createdAt: Date;
}

export type NewStoredUser = Pick<
  StoredUser,
  "email" | "name" | "role" | "passwordHash" | "mustChangePassword"
>;

/**
 * Users and their sessions over plain arrays (the `users` and `sessions` tables), serving both
 * the auth and the users-admin ports like the shared database does.
 */
export class InMemoryUserStore implements AuthRepository, UserRepository {
  users: StoredUser[] = [];
  sessions: NewSession[] = [];

  /** Test fixture helper: stores a user directly. */
  async addUser(input: NewStoredUser): Promise<AuthenticatedUser> {
    const user: StoredUser = {
      ...input,
      id: this.users.length + 1,
      deactivatedAt: null,
      createdAt: new Date(),
    };
    this.users = [...this.users, user];
    return toAuthenticatedUser(user);
  }

  /** Test fixture helper: marks a user deactivated without touching its sessions. */
  deactivate(userId: number, at: Date): void {
    this.requireUser(userId).deactivatedAt = at;
  }

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    const user = this.users.find((candidate) => candidate.email === email);
    return user ? toCredentials(user) : null;
  }

  async findCredentialsById(userId: number): Promise<UserCredentials | null> {
    const user = this.users.find(({ id }) => id === userId);
    return user ? toCredentials(user) : null;
  }

  /** Restores the users and sessions when revoking fails, like a database rollback. */
  async changePassword(
    userId: number,
    passwordHash: string,
    keepTokenHash: string,
  ): Promise<AuthenticatedUser> {
    const users = this.users.map((user) => ({ ...user }));
    const sessions = this.sessions;
    try {
      this.setPassword(userId, passwordHash, false);
      await this.deleteUserSessions(userId, keepTokenHash);
      return toAuthenticatedUser(this.requireUser(userId));
    } catch (error) {
      this.users = users;
      this.sessions = sessions;
      throw error;
    }
  }

  async createSession(session: NewSession): Promise<void> {
    this.sessions = [...this.sessions, { ...session }];
  }

  async findSession(tokenHash: string): Promise<StoredSession | null> {
    const session = this.sessions.find((candidate) => candidate.tokenHash === tokenHash);
    if (!session) return null;
    const user = this.requireUser(session.userId);
    return {
      tokenHash,
      expiresAt: session.expiresAt,
      user: toAuthenticatedUser(user),
      userActive: user.deactivatedAt === null,
    };
  }

  async extendSession(tokenHash: string, expiresAt: Date): Promise<void> {
    this.sessions = this.sessions.map((session) =>
      session.tokenHash === tokenHash ? { ...session, expiresAt } : session,
    );
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions = this.sessions.filter((session) => session.tokenHash !== tokenHash);
  }

  async deleteUserSessions(userId: number, exceptTokenHash?: string): Promise<void> {
    this.sessions = this.sessions.filter(
      (session) => session.userId !== userId || session.tokenHash === exceptTokenHash,
    );
  }

  async deleteExpiredSessions(now: Date): Promise<void> {
    this.sessions = this.sessions.filter((session) => session.expiresAt > now);
  }

  async list(): Promise<UserAccount[]> {
    return this.users.map(toUserAccount);
  }

  async findById(id: number): Promise<UserAccount | null> {
    const user = this.users.find((candidate) => candidate.id === id);
    return user ? toUserAccount(user) : null;
  }

  async create(input: NewUserAccount): Promise<UserAccount> {
    if (this.users.some(({ email }) => email === input.email)) {
      throw new DuplicateEmailError(input.email);
    }
    const { id } = await this.addUser(input);
    return toUserAccount(this.requireUser(id));
  }

  async setTemporaryPassword(id: number, passwordHash: string): Promise<UserAccount> {
    this.setPassword(id, passwordHash, true);
    return toUserAccount(this.requireUser(id));
  }

  async revokeSessions(userId: number): Promise<void> {
    await this.deleteUserSessions(userId);
  }

  /** Restores the users when `work` throws, like a database rollback. */
  async transaction<T>(work: (store: UserAccountStore) => Promise<T>): Promise<T> {
    const snapshot = this.users.map((user) => ({ ...user }));
    try {
      return await work({
        lockActiveAdminIds: async () =>
          this.users
            .filter(({ role, deactivatedAt }) => role === "ADMIN" && deactivatedAt === null)
            .map(({ id }) => id),
        findById: (id) => this.findById(id),
        update: async (id, changes: UserAccountChanges) => {
          const user = this.requireUser(id);
          if (changes.name !== undefined) user.name = changes.name;
          if (changes.role !== undefined) user.role = changes.role;
          if (changes.deactivatedAt !== undefined) user.deactivatedAt = changes.deactivatedAt;
          return toUserAccount(user);
        },
      });
    } catch (error) {
      this.users = snapshot;
      throw error;
    }
  }

  private setPassword(userId: number, passwordHash: string, mustChangePassword: boolean): void {
    const user = this.requireUser(userId);
    user.passwordHash = passwordHash;
    user.mustChangePassword = mustChangePassword;
  }

  protected requireUser(userId: number): StoredUser {
    const user = this.users.find(({ id }) => id === userId);
    if (!user) throw new Error(`Unknown user ${userId}`);
    return user;
  }
}

function toAuthenticatedUser(user: StoredUser): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

function toUserAccount(user: StoredUser): UserAccount {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    active: user.deactivatedAt === null,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt,
  };
}

function toCredentials(user: StoredUser): UserCredentials {
  return {
    user: toAuthenticatedUser(user),
    passwordHash: user.passwordHash,
    active: user.deactivatedAt === null,
  };
}

/** In-memory dependencies; `auth` is the concrete store so tests can add users. */
export type TestDependencies = {
  -readonly [K in keyof AppDependencies]: AppDependencies[K];
} & { auth: InMemoryUserStore; users: InMemoryUserStore };

/** Dependencies backed by in-memory ports; pass `overrides` to control one of them. */
export function createTestDependencies(
  overrides: Partial<TestDependencies> = {},
): TestDependencies {
  const userStore = new InMemoryUserStore();
  const localities = overrides.localities ?? new InMemoryLocalityRepository();
  const customers = overrides.customers ?? new InMemoryCustomerRepository();
  if (
    customers instanceof InMemoryCustomerRepository &&
    localities instanceof InMemoryLocalityRepository
  ) {
    customers.useLocalities(localities);
  }
  return {
    businessProfile: new InMemoryBusinessProfileRepository(),
    customers,
    localities,
    products: new InMemoryProductCatalogRepository(),
    paymentMethods: new InMemoryPaymentMethodRepository(),
    orders: new InMemoryOrderRepository(),
    auth: userStore,
    users: userStore,
    passwordHasher: new FakePasswordHasher(),
    ...overrides,
  };
}
