import type { Locality } from "../../localities/domain/locality.js";

export interface Customer {
  readonly id: number;
  readonly name: string;
  readonly address: string | null;
  readonly phone: string | null;
  readonly locality: Locality | null;
  readonly notes: string | null;
  /** When the customer was archived ("deleted"); `null` while active. Never hard-deleted. */
  readonly archivedAt: Date | null;
}

/** The editable fields of a customer; `localityId` must reference an existing locality. */
export interface CustomerFields {
  readonly name: string;
  readonly address: string | null;
  readonly phone: string | null;
  readonly localityId: number | null;
  readonly notes: string | null;
}

/** Fields to change; `undefined` keeps the current value. */
export type CustomerChanges = Partial<CustomerFields>;
