/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureSharedEnvLoaded } from "@sleipnir/core";

/** Lädt optional die gemeinsame .env-Konfiguration. */
export function ensureEnvLoaded(): void {
  ensureSharedEnvLoaded();
}

/** Liefert das Datenverzeichnis für Events, VAPID-Keys und Push-Abos. */
export function getDataDir(): string {
  return (Deno.env.get("EVENTMATE_DATA_DIR") ?? "./data").replace(/\/+$/, "");
}

/** Optionales Bearer-Token für schreibende Ingestion-Requests. */
export function getIngestToken(): string | undefined {
  const token = Deno.env.get("EVENTMATE_TOKEN")?.trim();
  return token ? token : undefined;
}

/** Basis-URL von Notemate für Kanban-Integration. */
export function getNotemateUrl(): string {
  return (Deno.env.get("NOTEMATE_URL") ?? "http://localhost:3003").replace(/\/+$/, "");
}

/** Kontakt-Subject für VAPID (RFC 8292). */
export function getVapidSubject(): string {
  return Deno.env.get("EVENTMATE_VAPID_SUBJECT")?.trim() || "mailto:admin@sleipnir.local";
}
