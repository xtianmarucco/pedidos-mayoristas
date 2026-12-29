/** Business data printed on the receipt header. */
export interface BusinessProfile {
  readonly name: string;
  readonly address: string;
  readonly logoUrl: string | null;
}
