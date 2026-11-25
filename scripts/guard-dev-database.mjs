#!/usr/bin/env node
// Guard for development-only database commands (`prisma migrate dev`, `prisma migrate reset`, seeds). Phase 4A.
// Refuses to continue when NODE_ENV=production or when DATABASE_URL points at a non-local host, because those commands
// can drop data or create migrations against the wrong database. Releases use `pnpm db:deploy` (prisma migrate deploy).
// Override for a deliberate remote development database only: ALLOW_REMOTE_DEV_DATABASE=true.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

let url = process.env.DATABASE_URL;
const envFile = resolve(import.meta.dirname, "..", ".env");
if (!url && existsSync(envFile)) url = readFileSync(envFile, "utf8").match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");

const fail = (msg) => {
  console.error(`Refusing: ${msg}`);
  process.exit(1);
};
if (process.env.NODE_ENV === "production") fail("NODE_ENV=production. Use `pnpm db:deploy` for releases; never `migrate dev`, `migrate reset` or seeds.");
if (!url) fail("DATABASE_URL is not set.");
let host;
try {
  host = new URL(url).hostname;
} catch {
  fail("DATABASE_URL is not a valid URL.");
}
const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
if (!local && process.env.ALLOW_REMOTE_DEV_DATABASE !== "true")
  fail(`DATABASE_URL points at "${host}", not a local database. Development commands run only against local databases.`);
