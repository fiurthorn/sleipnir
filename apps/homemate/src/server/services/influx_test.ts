/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { deviceCommandSchema, permitJoinSchema, type TelemetryEvent } from "../domain/types.ts";
import { formatInfluxLine } from "./influx.ts";

Deno.test("formatInfluxLine formats tags, fields, and timestamp", () => {
  const event: TelemetryEvent = {
    id: "ev-1",
    ts: "2026-12-05T20:00:00.000Z",
    ieeeAddr: "0x00124b0012345678",
    friendlyName: "Wohnzimmer Sensor",
    modelId: "SNZB-02",
    vendor: "SONOFF",
    type: "telemetry",
    metrics: {
      temperature: 21.5,
      humidity: 48.2,
      contact: true,
      note: 'ok "test"',
    },
  };

  const line = formatInfluxLine("zigbee_events", event);
  assertEquals(
    line,
    'zigbee_events,ieee=0x00124b0012345678,device=Wohnzimmer\\ Sensor,model=SNZB-02,type=telemetry temperature=21.5,humidity=48.2,contact=true,note="ok \\"test\\"" 1796500800000',
  );
});

Deno.test("formatInfluxLine returns null when metrics are empty", () => {
  const event: TelemetryEvent = {
    id: "ev-2",
    ts: "2026-12-05T20:00:00.000Z",
    ieeeAddr: "0x01",
    friendlyName: "Empty",
    modelId: "X",
    vendor: "Y",
    type: "telemetry",
    metrics: {},
  };

  assertEquals(formatInfluxLine("zigbee_events", event), null);
});

Deno.test("Bouncer schemas validate permitJoin and deviceCommand", () => {
  assertEquals(permitJoinSchema.safeParse({ seconds: 60 }).success, true);
  assertEquals(permitJoinSchema.safeParse({ seconds: 300 }).success, false);
  assertEquals(deviceCommandSchema.safeParse({ state: "ON", brightness: 120 }).success, true);
  assertEquals(deviceCommandSchema.safeParse({ state: "INVALID" }).success, false);
});
