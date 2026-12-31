import type { CustomerStatusFilter } from "@pedidos/shared";

import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type {
  CustomerPage,
  CustomerRepository,
  CustomerSearch,
} from "../application/customer-repository.js";
import type { Customer, CustomerChanges, CustomerFields } from "../domain/customer.js";

const customerSelect = {
  id: true,
  name: true,
  address: true,
  phone: true,
  notes: true,
  archivedAt: true,
  locality: { select: { id: true, name: true, postalCode: true } },
} satisfies Prisma.CustomerSelect;

const ARCHIVED_WHERE: Record<CustomerStatusFilter, Prisma.CustomerWhereInput> = {
  active: { archivedAt: null },
  archived: { archivedAt: { not: null } },
  all: {},
};

export class PrismaCustomerRepository implements CustomerRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async search({ text, status, limit, offset }: CustomerSearch): Promise<CustomerPage> {
    const contains = text === null ? undefined : { contains: text, mode: "insensitive" as const };
    const where: Prisma.CustomerWhereInput = {
      ...ARCHIVED_WHERE[status],
      ...(contains && { OR: [{ name: contains }, { address: contains }] }),
    };
    const [customers, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        orderBy: [{ name: "asc" }, { address: "asc" }, { id: "asc" }],
        skip: offset,
        take: limit,
        select: customerSelect,
      }),
      this.prisma.customer.count({ where }),
    ]);
    return { customers, total };
  }

  findById(id: number): Promise<Customer | null> {
    return this.prisma.customer.findUnique({ where: { id }, select: customerSelect });
  }

  create(fields: CustomerFields): Promise<Customer> {
    return this.prisma.customer.create({ data: fields, select: customerSelect });
  }

  update(id: number, changes: CustomerChanges): Promise<Customer> {
    return this.prisma.customer.update({ where: { id }, data: changes, select: customerSelect });
  }

  setArchivedAt(id: number, archivedAt: Date | null): Promise<Customer> {
    return this.prisma.customer.update({
      where: { id },
      data: { archivedAt },
      select: customerSelect,
    });
  }
}
