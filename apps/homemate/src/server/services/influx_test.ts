/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { deviceCommandSchema, permitJoinSchema, type TelemetryEvent } from "../domain/types.ts";
import { formatInfluxLine, parseInfluxClimateCsv, parseInfluxHistoryCsv } from "./influx.ts";

Deno.test("formatInfluxLine formats tags, fields, and timestamp", () => {
  const event: TelemetryEvent = {
    id: "ev-1",
    ts: "2026-12-05T20:00:00.000Z",
    ieeeAddr: "0x00124b0012345678",
    friendlyName: "Wohnzimmer Sensor",
    room: "Wohnzimmer",
    modelId: "SNZB-02",
    vendor: "SONOFF",
    type: "telemetry",
    metrics: {
      temperature: 21.5,
      humidity: 48.2,
      contact: true,
      note: 'ok "test"',
      modelId: "SNZB-02",
      swBuildId: "2.3.0",
    },
  };

  const line = formatInfluxLine("zigbee_events", event);
  assertEquals(
    line,
    'zigbee_events,ieee=0x00124b0012345678,device=Wohnzimmer\\ Sensor,model=SNZB-02,type=telemetry,room=Wohnzimmer temperature=21.5,humidity=48.2,contact=true,note="ok \\"test\\"" 1796500800000',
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

Deno.test("parseInfluxHistoryCsv parses pivoted temperature and humidity rows", () => {
  const csv = [
    "#group,false,false,true,true,false,false",
    ",result,table,_time,humidity,temperature",
    ",,0,2026-12-05T20:00:00Z,38.5,21.6",
    ",,0,2026-12-05T20:15:00Z,39.0,21.8",
  ].join("\n");

  const points = parseInfluxHistoryCsv(csv);
  assertEquals(points, [
    { ts: "2026-12-05T20:00:00Z", temperature: 21.6, humidity: 38.5 },
    { ts: "2026-12-05T20:15:00Z", temperature: 21.8, humidity: 39 },
  ]);
});

Deno.test("parseInfluxHistoryCsv handles multiple tables with different headers", () => {
  const csv = [
    ",result,table,_time,humidity,temperature",
    ",,0,2026-12-05T20:00:00Z,38.5,21.6",
    ",result,table,_time,room,humidity",
    ",,1,2026-12-05T20:18:00Z,Schlafzimmer,41.1",
  ].join("\n");

  const points = parseInfluxHistoryCsv(csv);
  assertEquals(points, [
    { ts: "2026-12-05T20:00:00Z", temperature: 21.6, humidity: 38.5 },
    { ts: "2026-12-05T20:18:00Z", humidity: 41.1 },
  ]);
});

Deno.test("parseInfluxHistoryCsv parses occupancy, illumination, and state rows", () => {
  const csv = [
    ",result,table,_time,illumination,occupancy,state",
    ",,0,2026-12-07T07:00:00Z,dim,true,",
    ",,0,2026-12-07T07:02:00Z,bright,false,OFF",
  ].join("\n");

  const points = parseInfluxHistoryCsv(csv);
  assertEquals(points, [
    { ts: "2026-12-07T07:00:00Z", occupancy: true, illumination: "dim" },
    { ts: "2026-12-07T07:02:00Z", occupancy: false, illumination: "bright", state: "OFF" },
  ]);
});

Deno.test("parseInfluxHistoryCsv parses pressure rows for barometer sensors", () => {
  const csv = [
    ",result,table,_time,humidity,pressure,temperature",
    ",,0,2026-12-13T16:00:00Z,48.2,1013.4,21.5",
    ",,0,2026-12-13T16:15:00Z,,1012.8,",
  ].join("\n");

  const points = parseInfluxHistoryCsv(csv);
  assertEquals(points, [
    { ts: "2026-12-13T16:00:00Z", temperature: 21.5, humidity: 48.2, pressure: 1013.4 },
    { ts: "2026-12-13T16:15:00Z", pressure: 1012.8 },
  ]);
});

Deno.test("parseInfluxClimateCsv groups temperature series by ieeeAddr", () => {
  const csv = [
    ",result,table,_time,_value,_field,ieee",
    ",,0,2026-12-13T18:00:00Z,21.52,temperature,0xaaa",
    ",,0,2026-12-13T18:15:00Z,21.64,temperature,0xaaa",
    ",result,table,_time,_value,_field,ieee",
    ",,1,2026-12-13T18:00:00Z,7.91,temperature,0xbbb",
  ].join("\n");

  const map = parseInfluxClimateCsv(csv);
  assertEquals(map.get("0xaaa"), [
    { ts: "2026-12-13T18:00:00Z", value: 21.52 },
    { ts: "2026-12-13T18:15:00Z", value: 21.64 },
  ]);
  assertEquals(map.get("0xbbb"), [
    { ts: "2026-12-13T18:00:00Z", value: 7.91 },
  ]);
});
