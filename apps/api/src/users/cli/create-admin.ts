/**
 * Creates an admin account (bootstrap of the first one, or a spare). Interactive: asks for email,
 * name and password; the password is never echoed and is not accepted as an argument, so it does
 * not end up in shell history or process listings.
 *
 * In the production API container (working directory `/app/apps/api`):
 *   npm run create-admin
 * Locally (after `pnpm build`, with `apps/api/.env`): pnpm --filter @pedidos/api create-admin
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

import { emailSchema, newPasswordSchema } from "@pedidos/shared";

import { Argon2PasswordHasher } from "../../auth/infrastructure/argon2-password-hasher.js";
import { ConflictError } from "../../common/errors.js";
import { createPrismaClient } from "../../db/client.js";
import { CreateAdmin } from "../application/manage-users.js";
import { PrismaUserRepository } from "../infrastructure/prisma-user-repository.js";

/** stdout that can be muted while a password is typed (readline echoes the keystrokes). */
class MutableOutput extends Writable {
  muted = false;

  override _write(chunk: Buffer, _encoding: BufferEncoding, done: () => void): void {
    if (!this.muted) process.stdout.write(chunk);
    done();
  }
}

async function main(): Promise<void> {
  const databaseUrl = process.env["DATABASE_URL"];
  if (!databaseUrl) throw new Error("DATABASE_URL is not set");

  const output = new MutableOutput();
  const rl = createInterface({
    input: process.stdin,
    output,
    terminal: Boolean(process.stdin.isTTY),
  });
  // Lines are buffered by the iterator, so piped input is not lost before a prompt is shown.
  const lines = rl[Symbol.asyncIterator]();

  const ask = async (prompt: string, hidden = false): Promise<string> => {
    process.stdout.write(prompt);
    output.muted = hidden;
    try {
      const { value, done } = await lines.next();
      if (done) throw new Error("Input ended before all answers were given");
      return String(value);
    } finally {
      output.muted = false;
      if (hidden) process.stdout.write("\n");
    }
  };

  const prisma = createPrismaClient(databaseUrl);
  try {
    const parsedEmail = emailSchema.safeParse(await ask("Email: "));
    if (!parsedEmail.success) throw new Error("The email is not valid");
    const email = parsedEmail.data;
    const name = (await ask("Name: ")).trim();
    if (!name) throw new Error("The name is required");
    const password = await ask("Password: ", true);
    const parsedPassword = newPasswordSchema.safeParse(password);
    if (!parsedPassword.success) {
      throw new Error(parsedPassword.error.issues.map(({ message }) => message).join("; "));
    }
    if ((await ask("Repeat password: ", true)) !== password) {
      throw new Error("The passwords do not match");
    }

    const admin = await new CreateAdmin(
      new PrismaUserRepository(prisma),
      new Argon2PasswordHasher(),
    ).execute({ email, name, password });
    console.log(`Admin created: ${admin.email} (id ${admin.id})`);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message =
    error instanceof ConflictError
      ? "Another user already uses this email"
      : error instanceof Error
        ? error.message
        : String(error);
  console.error(`create-admin failed: ${message}`);
  process.exit(1);
});
