/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SleipnirContext } from "@sleipnir/core";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { getIngestToken } from "../services/config.ts";
import {
  clearEventsByStatus,
  deleteEventById,
  eventCategorySchema,
  eventInputSchema,
  eventSeveritySchema,
  eventStatusSchema,
  ingestEvent,
  listEvents,
  subscribeEventStream,
  updateEventStatus,
} from "../services/events.ts";
import { createKanbanCardFromEvent, listNotemateBoards } from "../services/kanban.ts";
import {
  getVapidPublicKey,
  listPushSubscriptions,
  pushSubscriptionInputSchema,
  removePushSubscription,
  savePushSubscription,
  sendWebPushToAll,
} from "../services/push.ts";
import { collectTelemetrySample, evaluateTelemetryAlerts, getTelemetrySnapshot } from "../services/telemetry.ts";
import { listManagedServices, managedServiceIdSchema, restartManagedService } from "../services/services.ts";

export const eventsApi = new Hono();

function isAuthorizedIngest(c: SleipnirContext): boolean {
  const expected = getIngestToken();
  if (!expected) {
    return true;
  }
  const auth = c.req.header("Authorization") ?? "";
  return auth === `Bearer ${expected}`;
}

/** Listet Events mit optionalen Filtern (status, severity, category, source). */
eventsApi.get("/events", async (c: SleipnirContext) => {
  const rawStatus = c.req.query("status");
  const rawSeverity = c.req.query("severity");
  const rawCategory = c.req.query("category");
  const source = c.req.query("source")?.trim() || undefined;

  const statusParsed = rawStatus ? eventStatusSchema.safeParse(rawStatus) : null;
  if (statusParsed && !statusParsed.success) {
    return c.json({ error: "Ungültiger status-Parameter" }, 400);
  }
  const severityParsed = rawSeverity ? eventSeveritySchema.safeParse(rawSeverity) : null;
  if (severityParsed && !severityParsed.success) {
    return c.json({ error: "Ungültiger severity-Parameter" }, 400);
  }
  const categoryParsed = rawCategory ? eventCategorySchema.safeParse(rawCategory) : null;
  if (categoryParsed && !categoryParsed.success) {
    return c.json({ error: "Ungültiger category-Parameter" }, 400);
  }

  const data = await listEvents({
    status: statusParsed?.data,
    severity: severityParsed?.data,
    category: categoryParsed?.data,
    source,
  });
  return c.json(data);
});

/** SSE-Stream für Live-Updates im Dashboard. */
eventsApi.get("/events/stream", (c: SleipnirContext) => {
  return streamSSE(c, async (stream) => {
    const initial = await listEvents();
    await stream.writeSSE({
      event: "snapshot",
      data: JSON.stringify({ counts: initial.counts }),
    });

    const unsubscribe = subscribeEventStream((payload) => {
      void stream.writeSSE({
        event: payload.type,
        data: JSON.stringify(payload),
      }).catch(() => {});
    });

    const heartbeat = setInterval(() => {
      void stream.writeSSE({ event: "ping", data: "{}" }).catch(() => {});
    }, 25000);

    try {
      await new Promise<void>((resolve) => {
        c.req.raw.signal.addEventListener("abort", () => resolve(), { once: true });
      });
    } finally {
      clearInterval(heartbeat);
      unsubscribe();
    }
  });
});

/** Nimmt ein neues Event von einem Mate oder Host entgegen (mit Deduplizierung & Push). */
eventsApi.post("/events", async (c: SleipnirContext) => {
  if (!isAuthorizedIngest(c)) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Ungültiges JSON" }, 400);
  }

  const parsed = eventInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Validierungsfehler", issues: parsed.error.issues }, 400);
  }

  const res = await ingestEvent(parsed.data);
  if (res.shouldNotify) {
    void sendWebPushToAll({
      title: `[${res.event.source}] ${res.event.title}`,
      body: res.event.details ?? "Bitte in Eventmate prüfen.",
      tag: res.event.dedupeKey ?? res.event.id,
      url: `./?event=${encodeURIComponent(res.event.id)}`,
    });
  }

  return c.json({ ok: true, ...res }, res.deduplicated ? 200 : 201);
});

/** Aktualisiert den Status eines Events (open, acknowledged, archived). */
eventsApi.patch("/events/:id", async (c: SleipnirContext) => {
  const id = c.req.param("id")?.trim();
  if (!id) {
    return c.json({ error: "Fehlende Event-ID" }, 400);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Ungültiges JSON" }, 400);
  }

  if (typeof body !== "object" || body === null) {
    return c.json({ error: "Body muss ein Objekt sein" }, 400);
  }
  const statusParsed = eventStatusSchema.safeParse((body as Record<string, unknown>).status);
  if (!statusParsed.success) {
    return c.json({ error: "Ungültiger Status" }, 400);
  }

  const updated = await updateEventStatus(id, statusParsed.data);
  if (!updated) {
    return c.json({ error: "Event nicht gefunden" }, 404);
  }
  return c.json({ ok: true, event: updated });
});

/** Löscht ein einzelnes Event. */
eventsApi.delete("/events/:id", async (c: SleipnirContext) => {
  const id = c.req.param("id")?.trim();
  if (!id) {
    return c.json({ error: "Fehlende Event-ID" }, 400);
  }
  const deleted = await deleteEventById(id);
  if (!deleted) {
    return c.json({ error: "Event nicht gefunden" }, 404);
  }
  return c.json({ ok: true });
});

/** Leert archivierte oder bestätigte Events. */
eventsApi.post("/events/clear", async (c: SleipnirContext) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Ungültiges JSON" }, 400);
  }
  const rawStatus = typeof body === "object" && body !== null ? (body as Record<string, unknown>).status : undefined;
  if (rawStatus !== "archived" && rawStatus !== "acknowledged") {
    return c.json({ error: "status muss 'archived' oder 'acknowledged' sein" }, 400);
  }
  const removed = await clearEventsByStatus(rawStatus);
  return c.json({ ok: true, removed });
});

/** Liefert aktuelle Host-Telemetrie + Verlauf. */
eventsApi.get("/telemetry", async (c: SleipnirContext) => {
  const refresh = c.req.query("refresh") === "1";
  if (refresh) {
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
  const snapshot = await getTelemetrySnapshot();
  return c.json(snapshot);
});

/** Web Push: öffentlichen VAPID-Key und registrierte Abos abrufen. */
eventsApi.get("/push/config", async (c: SleipnirContext) => {
  const [publicKey, subscriptions] = await Promise.all([
    getVapidPublicKey(),
    listPushSubscriptions(),
  ]);
  return c.json({ publicKey, subscriptions });
});

/** Web Push: Gerät registrieren. */
eventsApi.post("/push/subscribe", async (c: SleipnirContext) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Ungültiges JSON" }, 400);
  }
  const parsed = pushSubscriptionInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Ungültige Push-Subscription", issues: parsed.error.issues }, 400);
  }
  const record = await savePushSubscription(parsed.data);
  return c.json({ ok: true, id: record.id }, 201);
});

/** Web Push: Gerät abmelden. */
eventsApi.post("/push/unsubscribe", async (c: SleipnirContext) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Ungültiges JSON" }, 400);
  }
  const endpoint = typeof body === "object" && body !== null ? (body as Record<string, unknown>).endpoint : undefined;
  if (typeof endpoint !== "string" || !endpoint.trim()) {
    return c.json({ error: "endpoint erforderlich" }, 400);
  }
  const removed = await removePushSubscription(endpoint.trim());
  return c.json({ ok: true, removed });
});

/** Web Push: Test-Benachrichtigung an alle registrierten Geräte senden. */
eventsApi.post("/push/test", async (c: SleipnirContext) => {
  const result = await sendWebPushToAll({
    title: "📡 Eventmate Test-Push",
    body: "Hintergrund-Benachrichtigungen für Sleipnir sind aktiv!",
    tag: "eventmate-test",
    url: "./",
  });
  return c.json({ ok: true, ...result });
});

/** Notemate Kanban: Boards abfragen. */
eventsApi.get("/kanban/boards", async (c: SleipnirContext) => {
  try {
    const boards = await listNotemateBoards();
    return c.json({ boards });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Notemate nicht erreichbar";
    return c.json({ error: message }, 502);
  }
});

/** Notemate Kanban: Event als Karte anlegen. */
eventsApi.post("/events/:id/kanban", async (c: SleipnirContext) => {
  const id = c.req.param("id")?.trim();
  if (!id) {
    return c.json({ error: "Fehlende Event-ID" }, 400);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Ungültiges JSON" }, 400);
  }

  if (typeof body !== "object" || body === null) {
    return c.json({ error: "Body muss ein Objekt sein" }, 400);
  }
  const { boardId, column, title } = body as Record<string, unknown>;
  if (typeof boardId !== "string" || !boardId.trim()) {
    return c.json({ error: "boardId erforderlich" }, 400);
  }

  try {
    const res = await createKanbanCardFromEvent(
      id,
      boardId.trim(),
      typeof column === "string" ? column : undefined,
      typeof title === "string" ? title : undefined,
    );
    return c.json({ ok: true, ...res }, 201);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kanban-Karte konnte nicht erstellt werden";
    return c.json({ error: message }, 400);
  }
});

/** Systemd-Dienste: Status aller Sleipnir-Mates abrufen. */
eventsApi.get("/services", async (c: SleipnirContext) => {
  const services = await listManagedServices();
  return c.json({ services });
});

/** Systemd-Dienste: Einen Sleipnir-Mate gezielt neu starten. */
eventsApi.post("/services/:id/restart", async (c: SleipnirContext) => {
  const rawId = c.req.param("id")?.trim();
  const parsed = managedServiceIdSchema.safeParse(rawId);
  if (!parsed.success) {
    return c.json({ error: "Unbekannter oder nicht erlaubter Dienst" }, 400);
  }

  const res = await restartManagedService(parsed.data);
  if (!res.ok) {
    return c.json({ error: res.error }, 502);
  }
  return c.json(res);
});
