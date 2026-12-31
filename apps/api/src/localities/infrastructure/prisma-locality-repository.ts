import type { PrismaClient } from "../../generated/prisma/client.js";
import type { LocalityRepository } from "../application/locality-repository.js";
import type { Locality } from "../domain/locality.js";

export class PrismaLocalityRepository implements LocalityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  list(): Promise<Locality[]> {
    return this.prisma.locality.findMany({
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, postalCode: true },
    });
  }

  async exists(id: number): Promise<boolean> {
    return (await this.prisma.locality.count({ where: { id } })) > 0;
  }
}
