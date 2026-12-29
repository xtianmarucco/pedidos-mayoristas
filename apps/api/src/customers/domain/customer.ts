export interface Locality {
  readonly id: number;
  readonly name: string;
  readonly postalCode: string | null;
}

export interface Customer {
  readonly id: number;
  readonly name: string;
  readonly address: string | null;
  readonly phone: string | null;
  readonly locality: Locality | null;
}
