/**
 * @project Sleipnir Stack / Core
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Schweregrad eines System- oder Mate-Events. */
export type SleipnirEventSeverity = "info" | "warning" | "error" | "critical";

/** Fachliche Kategorie eines Events. */
export type SleipnirEventCategory = "health" | "error" | "consistency" | "system" | "home";

/** Lebenszyklus-Status eines Events in Eventmate. */
export type SleipnirEventStatus = "open" | "acknowledged" | "archived";

/** Eingabe-Payload zum Melden eines Events an Eventmate. */
export interface SleipnirEventInput {
  /** Quell-App oder Dienst (z. B. "skaldmate", "scanmate", "homemate", "host"). */
  source: string;
  severity: SleipnirEventSeverity;
  category: SleipnirEventCategory;
  title: string;
  details?: string;
  /** Optionaler Deduplizierungsschlüssel für wiederkehrende Checks/Alarme. */
  dedupeKey?: string;
  /** Optionaler Deep-Link zurück in den auslösenden Mate. */
  link?: string;
  /** Optionale strukturierte Metadaten (rein technisch, keine sensiblen/NSFW-Inhalte). */
  meta?: Record<string, string | number | boolean>;
}

/** Persistiertes Event inkl. Server-Feldern. */
export interface SleipnirEvent extends SleipnirEventInput {
  id: string;
  status: SleipnirEventStatus;
  count: number;
  createdAt: string;
  lastSeenAt: string;
  acknowledgedAt?: string;
  archivedAt?: string;
  kanbanCardUrl?: string;
}

/**
 * Sendet ein technisches Event non-blocking an Eventmate.
 * Schlägt niemals mit einer Exception fehl, damit aufrufende Mates stabil bleiben.
 */
export async function reportEvent(input: SleipnirEventInput): Promise<boolean> {
  const source = input.source?.trim();
  const title = input.title?.trim();
  if (!source || !title) {
    return false;
  }

  const baseUrl = (Deno.env.get("EVENTMATE_URL") ?? "http://localhost:3008").replace(/\/+$/, "");
  const token = Deno.env.get("EVENTMATE_TOKEN")?.trim();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        ...input,
        source,
        title,
      }),
      signal: AbortSignal.timeout(2500),
    });
    return res.ok;
  } catch {
    return false;
  }
}
