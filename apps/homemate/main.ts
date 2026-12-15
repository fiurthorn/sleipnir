/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import app from "./src/server/router.tsx";
import { ensureEnvLoaded, getZigbeeConfig } from "./src/server/services/config.ts";
import { getZigbeeService } from "./src/server/services/zigbee.ts";

ensureEnvLoaded();

const rawPort = Deno.env.get("PORT") ?? "3009";
const parsedPort = Number(rawPort);
const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 3009;

const basePath = Deno.env.get("BASE_PATH");
const developMode = Deno.env.get("APP_ENV") === "development";

const zigbee = getZigbeeService();
const zigbeeConfig = getZigbeeConfig();

if (zigbeeConfig.autoConnect) {
  void zigbee.start();
} else {
  console.log("[Homemate] Auto-Connect deaktiviert (HOMEMATE_ZIGBEE_AUTOCONNECT=false).");
}

const server = Deno.serve({ port }, app(basePath, developMode).fetch);

let shuttingDown = false;
function shutdown(): void {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  const forceTimer = setTimeout(() => Deno.exit(0), 3_000);
  void Promise.allSettled([server.shutdown(), zigbee.stop()]).finally(() => {
    clearTimeout(forceTimer);
    Deno.exit(0);
  });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  Deno.addSignalListener(signal, shutdown);
}
