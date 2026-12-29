import express, { type Express } from "express";

import type { BusinessProfileRepository } from "./business-profile/application/business-profile-repository.js";
import { GetBusinessProfile } from "./business-profile/application/get-business-profile.js";
import { businessProfileRouter } from "./business-profile/infrastructure/business-profile-router.js";
import { errorHandler, notFoundHandler } from "./common/http/error-handler.js";
import type { CustomerRepository } from "./customers/application/customer-repository.js";
import { SearchCustomers } from "./customers/application/search-customers.js";
import { customersRouter } from "./customers/infrastructure/customers-router.js";
import { CreateOrder } from "./orders/application/create-order.js";
import type { OrderRepository } from "./orders/application/order-repository.js";
import { GetOrder, ListOrders } from "./orders/application/read-orders.js";
import { ordersRouter } from "./orders/infrastructure/orders-router.js";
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
  readonly products: ProductCatalogRepository;
  readonly paymentMethods: PaymentMethodRepository;
  readonly orders: OrderRepository;
}

/**
 * Builds the Express application without binding a port, so tests can exercise it in-process
 * with in-memory ports.
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");

  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/business-profile", businessProfileRouter(new GetBusinessProfile(deps.businessProfile)));
  app.use("/customers", customersRouter(new SearchCustomers(deps.customers)));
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
