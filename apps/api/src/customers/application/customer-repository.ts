import type { CustomerStatusFilter } from "@pedidos/shared";

import type { Customer, CustomerChanges, CustomerFields } from "../domain/customer.js";

export interface CustomerSearch {
  /** Case-insensitive text contained in the name or the address; `null` matches every customer. */
  readonly text: string | null;
  readonly status: CustomerStatusFilter;
  readonly limit: number;
  readonly offset: number;
}

export interface CustomerPage {
  readonly customers: Customer[];
  /** Customers matching the search across every page. */
  readonly total: number;
}

export interface CustomerRepository {
  /** Customers matching the search, ordered by name. */
  search(criteria: CustomerSearch): Promise<CustomerPage>;
  findById(id: number): Promise<Customer | null>;
  create(fields: CustomerFields): Promise<Customer>;
  /** Changes an existing customer. */
  update(id: number, changes: CustomerChanges): Promise<Customer>;
  /** Archives (a date) or restores (`null`) an existing customer. */
  setArchivedAt(id: number, archivedAt: Date | null): Promise<Customer>;
}
