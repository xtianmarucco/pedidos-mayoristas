import express, { type Express } from "express";

import type { AuthRepository } from "./auth/application/auth-repository.js";
import { ChangePassword } from "./auth/application/change-password.js";
import { Login } from "./auth/application/login.js";
import {
  DEFAULT_LOGIN_RATE_LIMITS,
  LoginRateLimiter,
  type LoginRateLimits,
} from "./auth/application/login-rate-limiter.js";
import type { PasswordHasher } from "./auth/application/password-hasher.js";
import { AuthenticateSession, Logout } from "./auth/application/sessions.js";
import { authRouter } from "./auth/infrastructure/auth-router.js";
import { rejectCrossSiteRequests } from "./auth/infrastructure/cross-site-protection.js";
import {
  attachSession,
  passwordChangeGate,
  requireSession,
} from "./auth/infrastructure/session-middleware.js";
import type { BusinessProfileRepository } from "./business-profile/application/business-profile-repository.js";
import { GetBusinessProfile } from "./business-profile/application/get-business-profile.js";
import { businessProfileRouter } from "./business-profile/infrastructure/business-profile-router.js";
import { errorHandler, notFoundHandler } from "./common/http/error-handler.js";
import { DEFAULT_TRUST_PROXY_HOPS } from "./config.js";
import type { CustomerRepository } from "./customers/application/customer-repository.js";
import {
  ArchiveCustomer,
  CreateCustomer,
  GetCustomer,
  ListCustomers,
  RestoreCustomer,
  UpdateCustomer,
} from "./customers/application/manage-customers.js";
import { customersRouter } from "./customers/infrastructure/customers-router.js";
import { ListLocalities } from "./localities/application/list-localities.js";
import type { LocalityRepository } from "./localities/application/locality-repository.js";
import { localitiesRouter } from "./localities/infrastructure/localities-router.js";
import { CreateOrder } from "./orders/application/create-order.js";
import type { OrderRepository } from "./orders/application/order-repository.js";
import { GetOrder, ListOrders } from "./orders/application/read-orders.js";
import { ordersRouter } from "./orders/infrastructure/orders-router.js";
import type { UserRepository } from "./users/application/user-repository.js";
import {
  CreateUser,
  ListUsers,
  ResetUserPassword,
  UpdateUser,
} from "./users/application/manage-users.js";
import { usersRouter } from "./users/infrastructure/users-router.js";
import { ListPaymentMethods } from "./payment-methods/application/list-payment-methods.js";
import type { PaymentMethodRepository } from "./payment-methods/application/payment-method-repository.js";
import { paymentMethodsRouter } from "./payment-methods/infrastructure/payment-methods-router.js";
import { ListProducts } from "./products/application/list-products.js";
import type { ProductCatalogRepository } from "./products/application/product-catalog-repository.js";
import { productsRouter } from "./products/infrastructure/products-router.js";

/** Driven ports the application needs; `composition.ts` provides the Prisma implementations. */
export interface AppDependencies {
  readonly businessProfile: BusinessProfileRepository;
  readonly customers: CustomerRepository;
  readonly localities: LocalityRepository;
  readonly products: ProductCatalogRepository;
  readonly paymentMethods: PaymentMethodRepository;
  readonly orders: OrderRepository;
  readonly auth: AuthRepository;
  readonly passwordHasher: PasswordHasher;
  readonly users: UserRepository;
}

export interface AppOptions {
  /** `Secure` session cookie (production, served over HTTPS). */
  readonly secureCookies: boolean;
  /** Reverse proxies trusted for `X-Forwarded-For` (Express `trust proxy` hop count). */
  readonly trustProxy: number;
  readonly loginRateLimits: LoginRateLimits;
}

export const DEFAULT_APP_OPTIONS: AppOptions = {
  secureCookies: false,
  trustProxy: DEFAULT_TRUST_PROXY_HOPS,
  loginRateLimits: DEFAULT_LOGIN_RATE_LIMITS,
};

/**
 * Builds the Express application without binding a port, so tests can exercise it in-process
 * with in-memory ports.
 */
export function createApp(deps: AppDependencies, options: Partial<AppOptions> = {}): Express {
  const { secureCookies, trustProxy, loginRateLimits } = {
    ...DEFAULT_APP_OPTIONS,
    ...options,
  };
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxy);

  app.use(express.json({ limit: "100kb" }));
  app.use(rejectCrossSiteRequests);

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  const loginLimiter = new LoginRateLimiter(loginRateLimits);
  app.use(attachSession(new AuthenticateSession(deps.auth), secureCookies));
  app.use(passwordChangeGate);
  app.use(
    "/auth",
    authRouter(
      {
        login: new Login(deps.auth, deps.passwordHasher, loginLimiter),
        logout: new Logout(deps.auth),
        changePassword: new ChangePassword(deps.auth, deps.passwordHasher, loginLimiter),
      },
      secureCookies,
    ),
  );
  app.use(
    "/users",
    usersRouter({
      listUsers: new ListUsers(deps.users),
      createUser: new CreateUser(deps.users, deps.passwordHasher),
      updateUser: new UpdateUser(deps.users, loginLimiter),
      resetUserPassword: new ResetUserPassword(deps.users, deps.passwordHasher, loginLimiter),
    }),
  );
  // Every route except `/health` and `/auth/login` needs a session; there is no switch to open them.
  app.use(requireSession);

  app.use("/business-profile", businessProfileRouter(new GetBusinessProfile(deps.businessProfile)));
  app.use(
    "/customers",
    customersRouter({
      listCustomers: new ListCustomers(deps.customers),
      getCustomer: new GetCustomer(deps.customers),
      createCustomer: new CreateCustomer(deps.customers, deps.localities),
      updateCustomer: new UpdateCustomer(deps.customers, deps.localities),
      archiveCustomer: new ArchiveCustomer(deps.customers),
      restoreCustomer: new RestoreCustomer(deps.customers),
    }),
  );
  app.use("/localities", localitiesRouter(new ListLocalities(deps.localities)));
  app.use("/products", productsRouter(new ListProducts(deps.products)));
  app.use("/payment-methods", paymentMethodsRouter(new ListPaymentMethods(deps.paymentMethods)));
  app.use(
    "/orders",
    ordersRouter({
      createOrder: new CreateOrder(deps.orders),
      listOrders: new ListOrders(deps.orders),
      getOrder: new GetOrder(deps.orders),
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
