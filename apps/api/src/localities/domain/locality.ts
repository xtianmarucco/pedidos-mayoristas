/** A city or town a customer belongs to (seeded; not created from the app). */
export interface Locality {
  readonly id: number;
  readonly name: string;
  readonly postalCode: string | null;
}
