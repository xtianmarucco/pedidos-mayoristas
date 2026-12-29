import type { PaymentMethod } from "../domain/payment-method.js";

export interface PaymentMethodRepository {
  /** Every payment method, ordered by `sortOrder`. */
  list(): Promise<PaymentMethod[]>;
}
