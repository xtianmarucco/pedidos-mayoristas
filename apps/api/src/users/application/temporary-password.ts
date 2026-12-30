import { randomInt } from "node:crypto";

/** Letters and digits without look-alikes (0/O, 1/l/I), easy to dictate or copy. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const LENGTH = 12;

/** A random temporary password (~70 bits), shown once to the admin. */
export function generateTemporaryPassword(): string {
  let password = "";
  for (let i = 0; i < LENGTH; i++) password += ALPHABET[randomInt(ALPHABET.length)];
  return password;
}
