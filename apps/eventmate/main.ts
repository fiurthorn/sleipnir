/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import app from "./src/server/router.tsx";
import { ensureEnvLoaded } from "./src/server/services/config.ts";
import { sendWebPushToAll } from "./src/server/services/push.ts";
import { collectTelemetrySample, evaluateTelemetryAlerts } from "./src/server/services/telemetry.ts";

ensureEnvLoaded();

const rawPort = Deno.env.get("PORT") ?? "3008";
const parsedPort = Number(rawPort);
const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 3008;

const basePath = Deno.env.get("BASE_PATH");
const developMode = Deno.env.get("APP_ENV") === "development";

async function runTelemetryCheck(): Promise<void> {
  const sample = await collectTelemetrySample();
  await evaluateTelemetryAlerts(sample, async (eventId, title, body) => {
    await sendWebPushToAll({
      title: `[host] ${title}`,
      body,
      tag: eventId,
      url: `./?event=${encodeURIComponent(eventId)}`,
    });
  });
}

// Initialen Telemetrie-Snapshot beim Start erfassen
void runTelemetryCheck();

if (typeof Deno.cron === "function") {
  Deno.cron("host-telemetry", "*/5 * * * *", async () => {
    await runTelemetryCheck();
  });
} else {
  console.warn("[Eventmate] Deno.cron nicht verfügbar (starte mit --unstable-cron).");
}

Deno.serve({ port }, app(basePath, developMode).fetch);
