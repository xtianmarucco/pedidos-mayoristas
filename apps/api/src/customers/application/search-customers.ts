import type { Customer } from "../domain/customer.js";
import type { CustomerRepository } from "./customer-repository.js";

/** Maximum number of customers returned by one search. */
export const CUSTOMER_SEARCH_LIMIT = 50;

/** Finds customers to pick for a new order. */
export class SearchCustomers {
  constructor(private readonly customers: CustomerRepository) {}

  execute(text?: string): Promise<Customer[]> {
    const trimmed = text?.trim();
    return this.customers.search({ text: trimmed ? trimmed : null, limit: CUSTOMER_SEARCH_LIMIT });
  }
}
