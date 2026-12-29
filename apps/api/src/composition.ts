import type { AppDependencies } from "./app.js";
import { PrismaBusinessProfileRepository } from "./business-profile/infrastructure/prisma-business-profile-repository.js";
import { PrismaCustomerRepository } from "./customers/infrastructure/prisma-customer-repository.js";
import type { PrismaClient } from "./generated/prisma/client.js";
import { PrismaOrderRepository } from "./orders/infrastructure/prisma-order-repository.js";
import { PrismaPaymentMethodRepository } from "./payment-methods/infrastructure/prisma-payment-method-repository.js";
import { PrismaProductCatalogRepository } from "./products/infrastructure/prisma-product-catalog-repository.js";

/** Composition root: wires the Prisma adapters into the application ports. */
export function createPrismaDependencies(prisma: PrismaClient): AppDependencies {
  return {
    businessProfile: new PrismaBusinessProfileRepository(prisma),
    customers: new PrismaCustomerRepository(prisma),
    products: new PrismaProductCatalogRepository(prisma),
    paymentMethods: new PrismaPaymentMethodRepository(prisma),
    orders: new PrismaOrderRepository(prisma),
  };
}
