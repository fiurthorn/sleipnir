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

export interface MatterConfig {
  enabled: boolean;
  vendorId: number;
  productId: number;
  passcode: number;
  discriminator: number;
  port: number;
  networkInterface: string;
  storageDir: string;
}

export interface EventmateConfig {
  url: string;
  token?: string;
}

function parseIntOrHex(raw: string | undefined, fallback: number): number {
  if (!raw?.trim()) {
    return fallback;
  }
  const trimmed = raw.trim();
  const parsed = trimmed.startsWith("0x") || trimmed.startsWith("0X") ? Number.parseInt(trimmed, 16) : Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

/** Liefert das Datenverzeichnis für Zigbee-DB, Geräte-Config und Backup. */
export function getDataDir(): string {
  return (Deno.env.get("HOMEMATE_DATA_DIR") ?? "./data").replace(/\/+$/, "");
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

/** Lädt die Matter-Bridge-Konfiguration (VID/PID passend zum Google-Home-Projekt). */
export function getMatterConfig(): MatterConfig {
  const enabled = (Deno.env.get("HOMEMATE_MATTER_ENABLED") ?? "true").toLowerCase() !== "false";
  const vendorId = parseIntOrHex(Deno.env.get("HOMEMATE_MATTER_VID"), 0xfff1);
  const productId = parseIntOrHex(Deno.env.get("HOMEMATE_MATTER_PID"), 0x8000);
  const passcode = parseIntOrHex(Deno.env.get("HOMEMATE_MATTER_PASSCODE"), 20202021);
  const discriminator = parseIntOrHex(Deno.env.get("HOMEMATE_MATTER_DISCRIMINATOR"), 3840);
  const port = parseIntOrHex(Deno.env.get("HOMEMATE_MATTER_PORT"), 5540);
  const networkInterface = (Deno.env.get("HOMEMATE_MATTER_INTERFACE") ?? "enp1s0").trim();

  return {
    enabled,
    vendorId,
    productId,
    passcode,
    discriminator,
    port,
    networkInterface,
    storageDir: `${getDataDir()}/matter`,
  };
}

/** Lädt die Eventmate-URL für ausgehende Regel-Benachrichtigungen. */
export function getEventmateConfig(): EventmateConfig {
  const url = (Deno.env.get("EVENTMATE_URL") ?? "http://localhost:3008").trim().replace(/\/+$/, "");
  const token = Deno.env.get("EVENTMATE_TOKEN")?.trim() || undefined;
  return { url, token };
}
