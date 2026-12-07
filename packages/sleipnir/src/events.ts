/**
 * @project Sleipnir Stack / Core
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { HTTPException } from "hono/http-exception";
import type { Sleipnir } from "./sleipnir.ts";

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
  /** Erzwingt Handy-Push auch bei info/warning. */
  push?: boolean;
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

const PROCESS_HOOK_KEY = Symbol.for("sleipnir.errorReportingInstalled");

function formatUnhandledErrorDetails(err: unknown): { name: string; details: string } {
  if (err instanceof Error) {
    return {
      name: err.name || "Error",
      details: err.stack || err.message || String(err),
    };
  }
  return {
    name: typeof err,
    details: String(err),
  };
}

/**
 * Registriert einen zentralen Fallback-Error-Handler auf der Hono-App sowie optional
 * Prozess-Handler (`unhandledrejection` / `error`). Erwartete 4xx-HTTPExceptions werden
 * unverändert durchgereicht; nur unbehandelte/5xx-Fehler landen als Event in Eventmate.
 */
export function installSleipnirErrorReporting(
  app: Sleipnir,
  source: string,
  options?: { installProcessHandlers?: boolean },
): void {
  app.onError((err, c) => {
    if (err instanceof HTTPException && err.status < 500) {
      return err.getResponse();
    }

    const method = c.req.method;
    const path = c.req.path;
    const { name, details } = formatUnhandledErrorDetails(err);
    console.error(`[${source}] Unhandled error on ${method} ${path}:`, err);

    const isEventmateIngest = source === "eventmate" && path.endsWith("/api/events");
    if (!isEventmateIngest) {
      void reportEvent({
        source,
        severity: "error",
        category: "error",
        title: `${source}: Unbehandelter Fehler (${method} ${path})`,
        details: details.slice(0, 4000),
        dedupeKey: `uncaught:${source}:${method}:${path}:${name}`,
        meta: { method, path, errorName: name },
      });
    }

    if (err instanceof HTTPException) {
      return err.getResponse();
    }
    if (path.includes("/api/")) {
      return c.json({ error: "Interner Serverfehler" }, 500);
    }
    return c.text("Interner Serverfehler", 500);
  });

  if (options?.installProcessHandlers === false) {
    return;
  }

  const g = globalThis as Record<PropertyKey, unknown>;
  if (g[PROCESS_HOOK_KEY]) {
    return;
  }
  g[PROCESS_HOOK_KEY] = true;

  const lastSent = new Map<string, number>();
  const reportProcessError = (kind: string, err: unknown) => {
    const { name, details } = formatUnhandledErrorDetails(err);
    const dedupeKey = `uncaught:${source}:process:${kind}:${name}`;
    const now = Date.now();
    const prev = lastSent.get(dedupeKey) ?? 0;
    if (now - prev < 5000) return;
    lastSent.set(dedupeKey, now);

    void reportEvent({
      source,
      severity: "error",
      category: "error",
      title: `${source}: Unbehandelter Prozessfehler (${kind})`,
      details: details.slice(0, 4000),
      dedupeKey,
      meta: { kind, errorName: name },
    });
  };

  globalThis.addEventListener("unhandledrejection", (event) => {
    reportProcessError("unhandledrejection", event.reason);
  });

  globalThis.addEventListener("error", (event) => {
    reportProcessError("error", event.error ?? event.message);
  });
}
