import type { PrismaClient } from "../../generated/prisma/client.js";
import type { PaymentMethodRepository } from "../application/payment-method-repository.js";
import type { PaymentMethod } from "../domain/payment-method.js";

export class PrismaPaymentMethodRepository implements PaymentMethodRepository {
  constructor(private readonly prisma: PrismaClient) {}

  list(): Promise<PaymentMethod[]> {
    return this.prisma.paymentMethod.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, code: true, name: true, defaultPriceMode: true },
    });
  }
}
