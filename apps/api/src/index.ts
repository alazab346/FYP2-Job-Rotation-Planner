import { createApp } from "./app.js";
import { config } from "./config.js";
import { ensurePermissions } from "./lib/permissions.js";

// Make sure the permission catalogue and default grants exist before serving (D-34).
await ensurePermissions();

createApp().listen(config.port, () => {
  console.log(`API server running at http://localhost:${config.port}`);
});
