import type { Customer } from "../domain/customer.js";

export interface CustomerSearch {
  /** Case-insensitive text contained in the name or the address; `null` matches every customer. */
  readonly text: string | null;
  readonly limit: number;
}

export interface CustomerRepository {
  /** Non-archived customers matching the search, ordered by name. */
  search(criteria: CustomerSearch): Promise<Customer[]>;
}
