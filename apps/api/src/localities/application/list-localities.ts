import type { Locality } from "../domain/locality.js";
import type { LocalityRepository } from "./locality-repository.js";

/** Localities to pick for a customer. */
export class ListLocalities {
  constructor(private readonly localities: LocalityRepository) {}

  execute(): Promise<Locality[]> {
    return this.localities.list();
  }
}
