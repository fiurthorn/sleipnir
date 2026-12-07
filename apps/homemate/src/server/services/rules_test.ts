/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import type { TelemetryEvent } from "../domain/types.ts";
import { evaluateConditions, matchesRuleTarget, renderRuleTemplate } from "./rules.ts";

Deno.test("evaluateConditions supports any (OR) for temperature bounds", () => {
  const when = {
    any: [
      { field: "temperature", gt: 23 },
      { field: "temperature", lt: 19 },
    ],
  };

  assertEquals(evaluateConditions(when, { temperature: 21 }), false);
  assertEquals(evaluateConditions(when, { temperature: 23.5 }), true);
  assertEquals(evaluateConditions(when, { temperature: 18.8 }), true);
});

Deno.test("evaluateConditions supports all (AND) across fields", () => {
  const when = {
    all: [
      { field: "temperature", gt: 22 },
      { field: "humidity", gte: 60 },
    ],
  };

  assertEquals(evaluateConditions(when, { temperature: 23, humidity: 55 }), false);
  assertEquals(evaluateConditions(when, { temperature: 23, humidity: 60 }), true);
});

Deno.test("renderRuleTemplate replaces event and metric placeholders", () => {
  const event: TelemetryEvent = {
    id: "ev-1",
    ts: "2026-12-06T10:00:00Z",
    ieeeAddr: "0x18690afffe173f6a",
    friendlyName: "Thermometer",
    room: "Schlafzimmer",
    modelId: "SNZB-02D",
    vendor: "SONOFF",
    type: "telemetry",
    metrics: { temperature: 18.7, humidity: 45.2 },
  };

  const rendered = renderRuleTemplate("{{room}}: {{temperature}} °C ({{friendlyName}})", event);
  assertEquals(rendered, "Schlafzimmer: 18.7 °C (Thermometer)");
});

Deno.test("matchesRuleTarget supports wildcard '*' and specific ieee", () => {
  const event: TelemetryEvent = {
    id: "ev-2",
    ts: "2026-12-07T08:00:00Z",
    ieeeAddr: "0x8c73dafffe2a20fd",
    friendlyName: "Bewegungsmelder",
    modelId: "SNZB-03P",
    vendor: "eWeLink",
    type: "telemetry",
    metrics: { battery: 15 },
  };

  assertEquals(
    matchesRuleTarget({
      id: "r1",
      name: "Batterie schwach",
      enabled: true,
      match: { ieee: "*" },
      when: { any: [{ field: "battery", lt: 20 }] },
      cooldownMinutes: 60,
      then: [],
    }, event),
    true,
  );
  assertEquals(
    matchesRuleTarget({
      id: "r2",
      name: "Nur Thermometer",
      enabled: true,
      match: { ieee: "0x18690afffe173f6a" },
      when: { any: [{ field: "battery", lt: 20 }] },
      cooldownMinutes: 60,
      then: [],
    }, event),
    false,
  );
});
