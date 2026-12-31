import type { Locality } from "../domain/locality.js";

export interface LocalityRepository {
  /** Every locality, ordered by name. */
  list(): Promise<Locality[]>;
  exists(id: number): Promise<boolean>;
}
