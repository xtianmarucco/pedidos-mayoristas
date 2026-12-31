import type { CustomerStatusFilter, UserRole } from "@pedidos/shared";

import type { Clock } from "../../auth/application/auth-repository.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../../common/errors.js";
import type { LocalityRepository } from "../../localities/application/locality-repository.js";
import type { Customer, CustomerChanges, CustomerFields } from "../domain/customer.js";
import type { CustomerPage, CustomerRepository } from "./customer-repository.js";

export interface ListCustomersInput {
  readonly q?: string | undefined;
  readonly status: CustomerStatusFilter;
  readonly limit: number;
  readonly offset: number;
}

/**
 * Lists customers by name: the order-form search and the customers screen. Archived customers are
 * visible to admins only, so a seller asking for them gets 403 instead of a silently filtered list.
 */
export class ListCustomers {
  constructor(private readonly customers: CustomerRepository) {}

  execute({ q, status, limit, offset }: ListCustomersInput, role: UserRole): Promise<CustomerPage> {
    if (status !== "active" && role !== "ADMIN") {
      throw new ForbiddenError("FORBIDDEN", "Only admins can see archived customers");
    }
    const trimmed = q?.trim();
    return this.customers.search({ text: trimmed ? trimmed : null, status, limit, offset });
  }
}

/** A customer the user may see: archived ones only for admins (404 otherwise, as if missing). */
async function findVisible(
  customers: CustomerRepository,
  id: number,
  role: UserRole,
): Promise<Customer> {
  const customer = await customers.findById(id);
  if (!customer || (customer.archivedAt !== null && role !== "ADMIN")) {
    throw new NotFoundError(`Customer ${id} not found`);
  }
  return customer;
}

async function assertLocalityExists(
  localities: LocalityRepository,
  localityId: number | null | undefined,
): Promise<void> {
  if (localityId != null && !(await localities.exists(localityId))) {
    throw new ValidationError([{ path: "localityId", message: "Unknown locality" }]);
  }
}

export class GetCustomer {
  constructor(private readonly customers: CustomerRepository) {}

  execute(id: number, role: UserRole): Promise<Customer> {
    return findVisible(this.customers, id, role);
  }
}

export interface CreateCustomerInput {
  readonly name: string;
  readonly address?: string | null | undefined;
  readonly phone?: string | null | undefined;
  readonly localityId?: number | null | undefined;
  readonly notes?: string | null | undefined;
}

export class CreateCustomer {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly localities: LocalityRepository,
  ) {}

  async execute(input: CreateCustomerInput): Promise<Customer> {
    const fields: CustomerFields = {
      name: input.name,
      address: input.address ?? null,
      phone: input.phone ?? null,
      localityId: input.localityId ?? null,
      notes: input.notes ?? null,
    };
    await assertLocalityExists(this.localities, fields.localityId);
    return this.customers.create(fields);
  }
}

export type UpdateCustomerInput = {
  readonly [K in keyof CustomerChanges]?: CustomerChanges[K] | undefined;
};

/** Edits a customer; sellers cannot reach archived ones (404). */
export class UpdateCustomer {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly localities: LocalityRepository,
  ) {}

  async execute(id: number, input: UpdateCustomerInput, role: UserRole): Promise<Customer> {
    await findVisible(this.customers, id, role);
    await assertLocalityExists(this.localities, input.localityId);
    const changes = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    ) as CustomerChanges;
    return this.customers.update(id, changes);
  }
}

/** Archives a customer (admins only, enforced by the router). Archiving twice keeps the first date. */
export class ArchiveCustomer {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly now: Clock = () => new Date(),
  ) {}

  async execute(id: number): Promise<Customer> {
    const customer = await findVisible(this.customers, id, "ADMIN");
    if (customer.archivedAt !== null) return customer;
    return this.customers.setArchivedAt(id, this.now());
  }
}

/** Restores an archived customer (admins only, enforced by the router); idempotent. */
export class RestoreCustomer {
  constructor(private readonly customers: CustomerRepository) {}

  async execute(id: number): Promise<Customer> {
    const customer = await findVisible(this.customers, id, "ADMIN");
    if (customer.archivedAt === null) return customer;
    return this.customers.setArchivedAt(id, null);
  }
}
