import type { PrismaClient } from "../../generated/prisma/client.js";
import type { CustomerRepository, CustomerSearch } from "../application/customer-repository.js";
import type { Customer } from "../domain/customer.js";

export class PrismaCustomerRepository implements CustomerRepository {
  constructor(private readonly prisma: PrismaClient) {}

  search({ text, limit }: CustomerSearch): Promise<Customer[]> {
    const contains = text === null ? undefined : { contains: text, mode: "insensitive" as const };
    return this.prisma.customer.findMany({
      where: {
        archivedAt: null,
        ...(contains && { OR: [{ name: contains }, { address: contains }] }),
      },
      orderBy: [{ name: "asc" }, { address: "asc" }, { id: "asc" }],
      take: limit,
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        locality: { select: { id: true, name: true, postalCode: true } },
      },
    });
  }
}
