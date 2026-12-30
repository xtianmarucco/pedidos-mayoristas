import { describe, expect, it } from "vitest";

import { Argon2PasswordHasher } from "./argon2-password-hasher.js";

describe("Argon2PasswordHasher", () => {
  const hasher = new Argon2PasswordHasher();

  it("produces a salted argon2id PHC string that verifies only the right password", async () => {
    const first = await hasher.hash("correct horse battery staple");
    const second = await hasher.hash("correct horse battery staple");

    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[\w+/]+\$[\w+/]+$/);
    expect(first).not.toBe(second);
    expect(await hasher.verify(first, "correct horse battery staple")).toBe(true);
    expect(await hasher.verify(first, "correct horse battery stapler")).toBe(false);
  });

  it("does not verify a malformed hash", async () => {
    expect(await hasher.verify("not-a-hash", "anything")).toBe(false);
  });
});
