import { createApp } from "./app.js";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { mailReadiness } from "./lib/mailer.js";
import { ensurePermissions } from "./lib/permissions.js";
import { prisma } from "./lib/prisma.js";
import { sessionStore, sessionStoreMode } from "./lib/session-store.js";

for (const warning of config.warnings) logger.warn(warning);

// Make sure the permission catalogue and default grants exist before serving (D-34).
await ensurePermissions();

// Persistent sessions: production refuses to start without the session table (migration 0012).
const sessionMode = await sessionStoreMode();
// Hourly, bounded cleanup of sessions that expired or were revoked more than a day ago (single instance).
const purgeSessions = () =>
  sessionStore
    .purge()
    .then((n) => n && logger.info("expired sessions purged", { rows: n }))
    .catch((e) => logger.error("session purge failed", { reason: e instanceof Error ? e.message : "unknown" }));
void purgeSessions();
setInterval(purgeSessions, 60 * 60 * 1000).unref();

// Check the mail service once at start-up (in the background) so the first visitor already gets a real answer.
void mailReadiness.check();

const server = createApp().listen(config.port, () => {
  logger.info("API listening", { port: config.port, production: config.isProduction, trustProxy: config.trustProxy, selfRegistration: config.selfRegistration, authStore: sessionMode });
});
// Slightly above typical proxy idle timeouts, so a keep-alive connection is not cut while the proxy reuses it.
server.keepAliveTimeout = 65_000;

// Graceful shutdown: stop accepting connections, let in-flight requests finish (bounded), then close the database
// pool. Containers send SIGTERM on stop/redeploy; a second signal or the deadline forces the exit.
let stopping = false;
function shutdown(signal: string) {
  if (stopping) process.exit(1);
  stopping = true;
  logger.info("shutting down", { signal });
  const deadline = setTimeout(() => {
    logger.error("shutdown deadline reached; exiting");
    process.exit(1);
  }, 10_000);
  deadline.unref();
  server.close(async () => {
    await prisma.$disconnect().catch(() => undefined);
    logger.info("shutdown complete");
    process.exit(0);
  });
  server.closeIdleConnections();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => logger.error("unhandled promise rejection", { reason: reason instanceof Error ? reason.message : String(reason) }));
