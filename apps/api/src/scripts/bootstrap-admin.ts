// CLI for the first-Administrator bootstrap (docs/operations/STAGING_DEPLOYMENT.md, step 6).
//
//   BOOTSTRAP_ADMIN_LOGIN=admin.jane [BOOTSTRAP_ADMIN_NAME="Jane Doe"] [BOOTSTRAP_ADMIN_EMAIL=...] \
//     node dist/scripts/bootstrap-admin.js            # then type the password and press Enter
//
// The password is read from standard input (never from a command-line argument, so it does not land in shell history
// or the process list), is not echoed back, and is never logged. The script prints only the new login ID.
import { createInterface } from "node:readline";
import { ZodError } from "zod";
import { bootstrapAdministrator } from "../lib/bootstrap-admin.js";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";

async function readPassword(): Promise<string> {
  const rl = createInterface({ input: process.stdin, terminal: false });
  if (process.stdin.isTTY) process.stderr.write("Type the new Administrator password and press Enter (it is shown as typed; prefer piping it from a password manager): ");
  for await (const line of rl) {
    rl.close();
    return line;
  }
  return "";
}

try {
  const loginIdentifier = process.env.BOOTSTRAP_ADMIN_LOGIN ?? "";
  const password = await readPassword();
  const result = await bootstrapAdministrator({
    loginIdentifier,
    password,
    fullName: process.env.BOOTSTRAP_ADMIN_NAME || undefined,
    email: process.env.BOOTSTRAP_ADMIN_EMAIL || undefined,
  });
  process.stdout.write(
    `Administrator "${result.loginIdentifier}" created (roles created: ${result.rolesCreated}). Sign in and choose a new password when asked.\n`,
  );
  process.exitCode = 0;
} catch (e) {
  const reason =
    e instanceof ZodError ? e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") : e instanceof HttpError ? e.message : "unexpected error";
  process.stderr.write(`Bootstrap refused: ${reason}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
