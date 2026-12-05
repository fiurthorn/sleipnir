/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureSharedEnvLoaded } from "@sleipnir/core";

/** Lädt optional die gemeinsame .env-Konfiguration. */
export function ensureEnvLoaded(): void {
  ensureSharedEnvLoaded();
}

export interface ZigbeeConfig {
  host: string;
  port: number;
  baudRate: number;
  adapter: "zstack" | "ember";
  dataDir: string;
  autoConnect: boolean;
}

export interface InfluxConfig {
  enabled: boolean;
  url: string;
  org: string;
  bucket: string;
  token: string;
  measurement: string;
}

/** Liefert das Datenverzeichnis für Zigbee-DB und Backup. */
export function getDataDir(): string {
  return (Deno.env.get("HOMEMATE_DATA_DIR") ?? "./data/homemate").replace(/\/+$/, "");
}

/** Lädt die Zigbee-Coordinator-Konfiguration aus den Umgebungsvariablen. */
export function getZigbeeConfig(): ZigbeeConfig {
  const host = (Deno.env.get("HOMEMATE_ZIGBEE_HOST") ?? "192.168.178.50").trim();
  const rawPort = Number(Deno.env.get("HOMEMATE_ZIGBEE_PORT") ?? "6638");
  const port = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 6638;

  const rawBaud = Number(Deno.env.get("HOMEMATE_ZIGBEE_BAUD") ?? "115200");
  const baudRate = Number.isInteger(rawBaud) && rawBaud > 0 ? rawBaud : 115200;

  const rawAdapter = Deno.env.get("HOMEMATE_ZIGBEE_ADAPTER")?.trim().toLowerCase();
  const adapter: "zstack" | "ember" = rawAdapter === "ember" ? "ember" : "zstack";

  const autoConnect = (Deno.env.get("HOMEMATE_ZIGBEE_AUTOCONNECT") ?? "true").toLowerCase() !== "false";

  return {
    host,
    port,
    baudRate,
    adapter,
    dataDir: getDataDir(),
    autoConnect,
  };
}

/** Lädt die optionale InfluxDB-Konfiguration (deaktiviert, wenn URL oder Token fehlt). */
export function getInfluxConfig(): InfluxConfig {
  const url = (Deno.env.get("INFLUX_URL") ?? "").trim().replace(/\/+$/, "");
  const org = (Deno.env.get("INFLUX_ORG") ?? "").trim();
  const bucket = (Deno.env.get("INFLUX_BUCKET") ?? "").trim();
  const token = (Deno.env.get("INFLUX_TOKEN") ?? "").trim();
  const measurement = (Deno.env.get("INFLUX_MEASUREMENT") ?? "zigbee_events").trim();

  const enabled = Boolean(url && org && bucket && token);
  return {
    enabled,
    url,
    org,
    bucket,
    token,
    measurement,
  };
}
