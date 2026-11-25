#!/usr/bin/env node
// Production web bundle check (Phase 4A). Run after `pnpm --filter web build`. Fails when the built app:
//  - contains a source map or a sourceMappingURL reference;
//  - contains the mock-mode demo password or mock sign-in markers;
//  - contains the value of any server-only secret from the environment or the root .env (values are never printed);
//  - lacks the generated _headers file with a Content Security Policy that forbids inline/eval scripts.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = join(root, "apps", "web", "dist");
const problems = [];
if (!existsSync(dist)) {
  console.error("apps/web/dist not found: build the web app first.");
  process.exit(1);
}

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(dist);

const SERVER_ONLY = ["JWT_SECRET", "DATABASE_URL", "SEED_PASSWORD", "POSTGRES_PASSWORD", "SMTP_PASSWORD", "METRICS_TOKEN"];
const secrets = new Map();
for (const k of SERVER_ONLY) if (process.env[k]) secrets.set(k, process.env[k]);
const dotenv = join(root, ".env");
if (existsSync(dotenv))
  for (const line of readFileSync(dotenv, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && SERVER_ONLY.includes(m[1])) secrets.set(m[1], m[2].trim().replace(/^["']|["']$/g, ""));
  }

for (const file of files) {
  const rel = file.slice(dist.length + 1).split("\\").join("/");
  if (rel.endsWith(".map")) problems.push(`source map published: ${rel}`);
  if (!/\.(js|css|html|txt|svg|json|webmanifest)$/.test(rel) && !rel.startsWith("_")) continue;
  const text = readFileSync(file, "utf8");
  if (/sourceMappingURL=/.test(text)) problems.push(`sourceMappingURL reference in ${rel}`);
  if (text.includes("demo1234")) problems.push(`mock demo password in ${rel}`);
  for (const [name, value] of secrets) if (value && value.length >= 6 && !value.includes("<") && text.includes(value)) problems.push(`value of ${name} found in ${rel}`);
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) problems.push(`private key in ${rel}`);
}

const headersFile = join(dist, "_headers");
if (!existsSync(headersFile)) problems.push("dist/_headers is missing");
else {
  const h = readFileSync(headersFile, "utf8");
  const csp = h.match(/Content-Security-Policy: (.*)/)?.[1] ?? "";
  if (!csp) problems.push("no Content-Security-Policy in _headers");
  if (/script-src[^;]*'unsafe-(inline|eval)'/.test(csp)) problems.push("CSP allows inline or eval scripts");
  if (!/frame-ancestors 'none'/.test(csp)) problems.push("CSP does not forbid framing");
}

if (problems.length) {
  console.error(`Web bundle check FAILED (${problems.length}):\n - ${problems.join("\n - ")}`);
  process.exit(1);
}
console.log(`Web bundle check passed: ${files.length} files, no source maps, no demo credentials, ${secrets.size} server-only values checked, CSP present.`);
