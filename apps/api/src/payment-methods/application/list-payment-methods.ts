import type { PaymentMethod } from "../domain/payment-method.js";
import type { PaymentMethodRepository } from "./payment-method-repository.js";

export class ListPaymentMethods {
  constructor(private readonly paymentMethods: PaymentMethodRepository) {}

  execute(): Promise<PaymentMethod[]> {
    return this.paymentMethods.list();
  }
}
