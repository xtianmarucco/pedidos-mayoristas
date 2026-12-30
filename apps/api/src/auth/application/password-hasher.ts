/** One-way password hashing (driven port). */
export interface PasswordHasher {
  /** Hashes with a fresh random salt; the result embeds its algorithm and parameters. */
  hash(password: string): Promise<string>;
  /** False for a wrong password and for a hash it cannot read. */
  verify(passwordHash: string, password: string): Promise<boolean>;
}
