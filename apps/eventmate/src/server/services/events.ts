/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SleipnirEvent, SleipnirEventCategory, SleipnirEventInput, SleipnirEventSeverity, SleipnirEventStatus } from "@sleipnir/core";
import { z } from "zod";
import { getDataDir } from "./config.ts";

const MAX_STORED_EVENTS = 500;

export const eventSeveritySchema = z.enum(["info", "warning", "error", "critical"]);
export const eventCategorySchema = z.enum(["health", "error", "consistency", "system", "home"]);
export const eventStatusSchema = z.enum(["open", "acknowledged", "archived"]);

export const eventInputSchema = z.object({
  source: z.string().trim().min(1).max(64),
  severity: eventSeveritySchema,
  category: eventCategorySchema,
  title: z.string().trim().min(1).max(200),
  details: z.string().max(4000).optional(),
  dedupeKey: z.string().trim().min(1).max(160).optional(),
  link: z.string().trim().max(500).optional(),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  push: z.boolean().optional(),
});

export type EventStreamListener = (payload: { type: string; event?: SleipnirEvent; counts?: EventCounts }) => void;

export interface EventCounts {
  open: number;
  acknowledged: number;
  archived: number;
  criticalOpen: number;
  errorOpen: number;
}

export interface IngestResult {
  event: SleipnirEvent;
  deduplicated: boolean;
  shouldNotify: boolean;
}

const listeners = new Set<EventStreamListener>();
let eventsCache: SleipnirEvent[] | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function getEventsFilePath(): string {
  return `${getDataDir()}/events.json`;
}

async function ensureLoaded(): Promise<SleipnirEvent[]> {
  if (eventsCache !== null) {
    return eventsCache;
  }

  const filePath = getEventsFilePath();
  try {
    const raw = await Deno.readTextFile(filePath);
    const parsed = JSON.parse(raw) as unknown;
    eventsCache = Array.isArray(parsed) ? (parsed as SleipnirEvent[]) : [];
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) {
      eventsCache = [];
    } else {
      console.error("[Eventmate] Fehler beim Lesen von events.json:", err);
      eventsCache = [];
    }
  }
  return eventsCache;
}

async function persistEvents(items: SleipnirEvent[]): Promise<void> {
  const dir = getDataDir();
  const filePath = getEventsFilePath();
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;

  writeQueue = writeQueue.then(async () => {
    await Deno.mkdir(dir, { recursive: true });
    await Deno.writeTextFile(tmpPath, JSON.stringify(items, null, 2));
    await Deno.rename(tmpPath, filePath);
  });

  await writeQueue;
}

function severityRank(s: SleipnirEventSeverity): number {
  switch (s) {
    case "critical":
      return 4;
    case "error":
      return 3;
    case "warning":
      return 2;
    case "info":
      return 1;
  }
}

export function computeEventCounts(items: SleipnirEvent[]): EventCounts {
  let open = 0;
  let acknowledged = 0;
  let archived = 0;
  let criticalOpen = 0;
  let errorOpen = 0;

  for (const item of items) {
    if (item.status === "open") {
      open++;
      if (item.severity === "critical") criticalOpen++;
      if (item.severity === "error") errorOpen++;
    } else if (item.status === "acknowledged") {
      acknowledged++;
    } else if (item.status === "archived") {
      archived++;
    }
  }
  return { open, acknowledged, archived, criticalOpen, errorOpen };
}

function broadcast(type: string, event?: SleipnirEvent): void {
  const counts = eventsCache ? computeEventCounts(eventsCache) : undefined;
  for (const listener of listeners) {
    try {
      listener({ type, event, counts });
    } catch {
      // Listener-Fehler isolieren
    }
  }
}

/** Registriert einen SSE-Listener für Live-Event-Updates. */
export function subscribeEventStream(listener: EventStreamListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Listet Events optional gefiltert nach Status, Severity oder Source. */
export async function listEvents(filter?: {
  status?: SleipnirEventStatus;
  severity?: SleipnirEventSeverity;
  category?: SleipnirEventCategory;
  source?: string;
}): Promise<{ events: SleipnirEvent[]; counts: EventCounts }> {
  const items = await ensureLoaded();
  const counts = computeEventCounts(items);

  const filtered = items.filter((item) => {
    if (filter?.status && item.status !== filter.status) return false;
    if (filter?.severity && item.severity !== filter.severity) return false;
    if (filter?.category && item.category !== filter.category) return false;
    if (filter?.source && item.source !== filter.source) return false;
    return true;
  });

  return { events: filtered, counts };
}

/** Liefert ein einzelnes Event anhand seiner ID. */
export async function getEventById(id: string): Promise<SleipnirEvent | null> {
  const items = await ensureLoaded();
  return items.find((item) => item.id === id) ?? null;
}

/**
 * Nimmt ein Event entgegen, dedupliziert offene Meldungen mit gleichem `dedupeKey`
 * und signalisiert, ob ein Push-Alarm ausgelöst werden soll.
 */
export async function ingestEvent(input: SleipnirEventInput): Promise<IngestResult> {
  const items = await ensureLoaded();
  const now = new Date().toISOString();

  if (input.dedupeKey) {
    const existing = items.find((item) => item.dedupeKey === input.dedupeKey && item.status === "open");
    if (existing) {
      const upgradedSeverity = severityRank(input.severity) > severityRank(existing.severity) ? input.severity : existing.severity;
      const wasBelowAlert = severityRank(existing.severity) < 3 && existing.push !== true;
      const isNowAlert = severityRank(upgradedSeverity) >= 3 || input.push === true;

      existing.severity = upgradedSeverity;
      if (input.push === true) {
        existing.push = true;
      }
      existing.title = input.title;
      existing.details = input.details ?? existing.details;
      existing.link = input.link ?? existing.link;
      existing.meta = input.meta ?? existing.meta;
      existing.count += 1;
      existing.lastSeenAt = now;

      await persistEvents(items);
      broadcast("event:updated", existing);
      return {
        event: existing,
        deduplicated: true,
        shouldNotify: wasBelowAlert && isNowAlert,
      };
    }
  }

  const created: SleipnirEvent = {
    id: crypto.randomUUID(),
    source: input.source,
    severity: input.severity,
    category: input.category,
    title: input.title,
    details: input.details,
    dedupeKey: input.dedupeKey,
    link: input.link,
    meta: input.meta,
    push: input.push,
    status: "open",
    count: 1,
    createdAt: now,
    lastSeenAt: now,
  };

  items.unshift(created);
  if (items.length > MAX_STORED_EVENTS) {
    items.length = MAX_STORED_EVENTS;
  }

  await persistEvents(items);
  broadcast("event:created", created);

  return {
    event: created,
    deduplicated: false,
    shouldNotify: created.severity === "error" || created.severity === "critical" || created.push === true,
  };
}

/** Aktualisiert den Status oder die Kanban-Verknüpfung eines Events. */
export async function updateEventStatus(
  id: string,
  status: SleipnirEventStatus,
  kanbanCardUrl?: string,
): Promise<SleipnirEvent | null> {
  const items = await ensureLoaded();
  const target = items.find((item) => item.id === id);
  if (!target) {
    return null;
  }

  const now = new Date().toISOString();
  target.status = status;
  if (status === "acknowledged" && !target.acknowledgedAt) {
    target.acknowledgedAt = now;
  }
  if (status === "archived" && !target.archivedAt) {
    target.archivedAt = now;
  }
  if (kanbanCardUrl) {
    target.kanbanCardUrl = kanbanCardUrl;
  }

  await persistEvents(items);
  broadcast("event:updated", target);
  return target;
}

/** Löscht ein einzelnes Event anhand seiner ID. */
export async function deleteEventById(id: string): Promise<boolean> {
  const items = await ensureLoaded();
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) {
    return false;
  }

  const [removed] = items.splice(index, 1);
  await persistEvents(items);
  broadcast("event:deleted", removed);
  return true;
}

/** Entfernt alle archivierten (oder optional alle bestätigten) Events. */
export async function clearEventsByStatus(status: "archived" | "acknowledged"): Promise<number> {
  const items = await ensureLoaded();
  const before = items.length;
  const remaining = items.filter((item) => item.status !== status);
  const removedCount = before - remaining.length;

  if (removedCount === 0) {
    return 0;
  }

  eventsCache = remaining;
  await persistEvents(remaining);
  broadcast("event:cleared");
  return removedCount;
}
