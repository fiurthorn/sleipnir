/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SleipnirContext } from "@sleipnir/core";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { climateFieldSchema, deviceCommandSchema, deviceMetadataSchema, historyRangeSchema, permitJoinSchema, ruleSchema } from "../domain/types.ts";
import { getZigbeeService } from "../services/zigbee.ts";

export const homeApi = new Hono();

homeApi.get("/status", (c: SleipnirContext) => {
  return c.json(getZigbeeService().getStatus());
});

homeApi.get("/devices", (c: SleipnirContext) => {
  return c.json({ devices: getZigbeeService().listDevices() });
});

homeApi.get("/events", (c: SleipnirContext) => {
  const rawLimit = Number(c.req.query("limit") ?? "50");
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? rawLimit : 50;
  return c.json({ events: getZigbeeService().listEvents(limit) });
});

homeApi.get("/events/stream", (c: SleipnirContext) => {
  const service = getZigbeeService();
  return streamSSE(c, async (stream) => {
    await stream.writeSSE({
      event: "snapshot",
      data: JSON.stringify({
        status: service.getStatus(),
        devices: service.listDevices(),
        events: service.listEvents(30),
      }),
    });

    const unsubscribe = service.subscribe((event) => {
      void stream.writeSSE({
        event: "telemetry",
        data: JSON.stringify(event),
      });
    });

    const keepAlive = setInterval(() => {
      void stream.writeSSE({ event: "ping", data: "ok" });
    }, 25_000);

    try {
      await new Promise<void>((resolve) => {
        c.req.raw.signal.addEventListener("abort", () => resolve(), { once: true });
      });
    } finally {
      clearInterval(keepAlive);
      unsubscribe();
    }
  });
});

homeApi.post("/permit-join", async (c: SleipnirContext) => {
  const body = await c.req.json().catch(() => null);
  const parsed = permitJoinSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return c.json({ error: "Ungültige Permit-Join-Parameter", details: parsed.error.flatten() }, 400);
  }

  try {
    const result = await getZigbeeService().permitJoin(parsed.data.seconds);
    return c.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return c.json({ error: msg }, 503);
  }
});

homeApi.post("/devices/:ieee/command", async (c: SleipnirContext) => {
  const ieee = c.req.param("ieee")?.trim();
  if (!ieee) {
    return c.json({ error: "Fehlende Geräte-IEEE-Adresse" }, 400);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = deviceCommandSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Ungültiger Gerätebefehl", details: parsed.error.flatten() }, 400);
  }

  if (Object.keys(parsed.data).length === 0) {
    return c.json({ error: "Mindestens ein Steuerfeld (state, brightness, color_temp) erforderlich" }, 400);
  }

  try {
    const result = await getZigbeeService().sendCommand(ieee, parsed.data);
    return c.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const status = msg.includes("nicht gefunden") ? 404 : 503;
    return c.json({ error: msg }, status);
  }
});

homeApi.patch("/devices/:ieee", async (c: SleipnirContext) => {
  const ieee = c.req.param("ieee")?.trim();
  if (!ieee) {
    return c.json({ error: "Fehlende Geräte-IEEE-Adresse" }, 400);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = deviceMetadataSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Ungültige Gerätedaten", details: parsed.error.flatten() }, 400);
  }

  try {
    const metadata = await getZigbeeService().updateDeviceMetadata(ieee, parsed.data);
    return c.json({ ok: true, ieeeAddr: ieee, ...metadata });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return c.json({ error: msg }, 404);
  }
});

homeApi.get("/devices/:ieee/history", async (c: SleipnirContext) => {
  const ieee = c.req.param("ieee")?.trim();
  if (!ieee) {
    return c.json({ error: "Fehlende Geräte-IEEE-Adresse" }, 400);
  }

  const rawRange = c.req.query("range") ?? "24h";
  const parsedRange = historyRangeSchema.safeParse(rawRange);
  if (!parsedRange.success) {
    return c.json({ error: "Ungültiger Zeitraum (erlaubt: 1h, 6h, 24h, 7d)" }, 400);
  }

  try {
    const points = await getZigbeeService().getDeviceHistory(ieee, parsedRange.data);
    return c.json({ ieeeAddr: ieee, range: parsedRange.data, points });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return c.json({ error: msg }, 502);
  }
});

homeApi.get("/climate/history", async (c: SleipnirContext) => {
  const rawRange = c.req.query("range") ?? "24h";
  const parsedRange = historyRangeSchema.safeParse(rawRange);
  if (!parsedRange.success) {
    return c.json({ error: "Ungültiger Zeitraum (erlaubt: 1h, 6h, 24h, 7d)" }, 400);
  }

  const rawField = c.req.query("field") ?? "temperature";
  const parsedField = climateFieldSchema.safeParse(rawField);
  if (!parsedField.success) {
    return c.json({ error: "Ungültiges Klimafeld (erlaubt: temperature, humidity, dew_point)" }, 400);
  }

  try {
    const series = await getZigbeeService().getClimateHistory(parsedRange.data, parsedField.data);
    return c.json({ range: parsedRange.data, field: parsedField.data, series });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return c.json({ error: msg }, 502);
  }
});

homeApi.get("/rules", (c: SleipnirContext) => {
  return c.json({ rules: getZigbeeService().listRules() });
});

homeApi.post("/rules", async (c: SleipnirContext) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ruleSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Ungültige Regeldefinition", details: parsed.error.flatten() }, 400);
  }

  const saved = await getZigbeeService().saveRule(parsed.data);
  return c.json({ ok: true, rule: saved });
});

homeApi.delete("/rules/:id", async (c: SleipnirContext) => {
  const id = c.req.param("id")?.trim();
  if (!id) {
    return c.json({ error: "Fehlende Regel-ID" }, 400);
  }
  const removed = await getZigbeeService().deleteRule(id);
  if (!removed) {
    return c.json({ error: `Regel '${id}' nicht gefunden` }, 404);
  }
  return c.json({ ok: true, id });
});
