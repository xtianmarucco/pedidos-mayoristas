import type { AppDependencies } from "./app.js";
import { Argon2PasswordHasher } from "./auth/infrastructure/argon2-password-hasher.js";
import { PrismaAuthRepository } from "./auth/infrastructure/prisma-auth-repository.js";
import { PrismaBusinessProfileRepository } from "./business-profile/infrastructure/prisma-business-profile-repository.js";
import { PrismaCustomerRepository } from "./customers/infrastructure/prisma-customer-repository.js";
import type { PrismaClient } from "./generated/prisma/client.js";
import { PrismaLocalityRepository } from "./localities/infrastructure/prisma-locality-repository.js";
import { PrismaOrderRepository } from "./orders/infrastructure/prisma-order-repository.js";
import { PrismaPaymentMethodRepository } from "./payment-methods/infrastructure/prisma-payment-method-repository.js";
import { PrismaUserRepository } from "./users/infrastructure/prisma-user-repository.js";
import { PrismaProductCatalogRepository } from "./products/infrastructure/prisma-product-catalog-repository.js";

/** Composition root: wires the Prisma adapters into the application ports. */
export function createPrismaDependencies(prisma: PrismaClient): AppDependencies {
  return {
    businessProfile: new PrismaBusinessProfileRepository(prisma),
    customers: new PrismaCustomerRepository(prisma),
    localities: new PrismaLocalityRepository(prisma),
    products: new PrismaProductCatalogRepository(prisma),
    paymentMethods: new PrismaPaymentMethodRepository(prisma),
    orders: new PrismaOrderRepository(prisma),
    auth: new PrismaAuthRepository(prisma),
    passwordHasher: new Argon2PasswordHasher(),
    users: new PrismaUserRepository(prisma),
  };
}
