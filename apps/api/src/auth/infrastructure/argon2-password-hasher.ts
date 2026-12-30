import { argon2, randomBytes, timingSafeEqual } from "node:crypto";

import type { PasswordHasher } from "../application/password-hasher.js";

interface Argon2Options {
  /** Memory in KiB. */
  readonly memory: number;
  readonly passes: number;
  readonly parallelism: number;
}

/** OWASP Password Storage Cheat Sheet minimum for argon2id: 19 MiB, 2 iterations, 1 lane. */
const DEFAULT_OPTIONS: Argon2Options = { memory: 19_456, passes: 2, parallelism: 1 };
const SALT_BYTES = 16;
const TAG_BYTES = 32;
const ARGON2_VERSION = 19;

const PHC_PATTERN =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

/**
 * argon2id through Node's built-in `crypto.argon2` (Node >= 24.7), so no native npm module has to
 * build in the Docker image. Hashes are PHC strings (`$argon2id$v=19$m=..,t=..,p=..$salt$hash`,
 * unpadded base64), which keep their parameters: raising them later still verifies old hashes.
 */
export class Argon2PasswordHasher implements PasswordHasher {
  constructor(private readonly options: Argon2Options = DEFAULT_OPTIONS) {}

  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const tag = await derive(password, salt, this.options, TAG_BYTES);
    const { memory, passes, parallelism } = this.options;
    return `$argon2id$v=${ARGON2_VERSION}$m=${memory},t=${passes},p=${parallelism}$${b64(salt)}$${b64(tag)}`;
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    const match = PHC_PATTERN.exec(passwordHash);
    if (!match) return false;
    const [, memory, passes, parallelism, salt, expected] = match;
    const expectedTag = Buffer.from(expected!, "base64");
    const options = {
      memory: Number(memory),
      passes: Number(passes),
      parallelism: Number(parallelism),
    };
    const tag = await derive(password, Buffer.from(salt!, "base64"), options, expectedTag.length);
    return tag.length === expectedTag.length && timingSafeEqual(tag, expectedTag);
  }
}

function derive(
  password: string,
  salt: Buffer,
  { memory, passes, parallelism }: Argon2Options,
  tagLength: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2(
      "argon2id",
      { message: password, nonce: salt, memory, passes, parallelism, tagLength },
      (error, derivedKey) => (error ? reject(error) : resolve(derivedKey)),
    );
  });
}

const b64 = (bytes: Buffer) => bytes.toString("base64").replace(/=+$/, "");
