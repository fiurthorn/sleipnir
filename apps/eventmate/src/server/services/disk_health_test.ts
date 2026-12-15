/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { type DiskSmartStatus, evaluateDiskHealth, formatDriveLabel, parseUdisksAtaProperties } from "./disk_health.ts";

Deno.test("formatDriveLabel extracts model and short serial", () => {
  assertEquals(
    formatDriveLabel("/org/freedesktop/UDisks2/drives/P3_2TB_9551010560126"),
    "P3 2TB (560126)",
  );
  assertEquals(
    formatDriveLabel("/org/freedesktop/UDisks2/drives/RS512GSSD310_EC120202A004298"),
    "RS512GSSD310 (004298)",
  );
});

Deno.test("parseUdisksAtaProperties parses UDisks2 JSON payload", () => {
  const sampleJson = JSON.stringify({
    type: "a{sv}",
    data: [{
      SmartSupported: { type: "b", data: true },
      SmartEnabled: { type: "b", data: true },
      SmartFailing: { type: "b", data: false },
      SmartPowerOnSeconds: { type: "t", data: 21574800 },
      SmartTemperature: { type: "d", data: 326 },
      SmartNumAttributesFailing: { type: "i", data: 0 },
      SmartNumAttributesFailedInThePast: { type: "i", data: 0 },
      SmartNumBadSectors: { type: "x", data: 24 },
    }],
  });

  const parsed = parseUdisksAtaProperties(
    "/org/freedesktop/UDisks2/drives/P3_2TB_9551010560126",
    sampleJson,
  );
  assertEquals(parsed?.badSectors, 24);
  assertEquals(parsed?.temperatureC, 53);
  assertEquals(parsed?.powerOnHours, 5993);
  assertEquals(parsed?.smartFailing, false);
});

Deno.test("evaluateDiskHealth emits info without push when stable", () => {
  const drives: DiskSmartStatus[] = [
    {
      id: "P3_2TB_9551010560126",
      label: "P3 2TB (560126)",
      smartSupported: true,
      smartEnabled: true,
      smartFailing: false,
      badSectors: 24,
      numAttributesFailing: 0,
      numAttributesFailedInThePast: 0,
      temperatureC: 53,
      powerOnHours: 5993,
    },
    {
      id: "RS512GSSD310_EC120202A004298",
      label: "RS512GSSD310 (004298)",
      smartSupported: true,
      smartEnabled: true,
      smartFailing: false,
      badSectors: 0,
      numAttributesFailing: 0,
      numAttributesFailedInThePast: 0,
      temperatureC: 47,
      powerOnHours: 9802,
    },
  ];

  const evalResult = evaluateDiskHealth(drives, {
    drives: {
      P3_2TB_9551010560126: { badSectors: 24, updatedAt: "2026-12-07T07:00:00Z" },
      RS512GSSD310_EC120202A004298: { badSectors: 0, updatedAt: "2026-12-07T07:00:00Z" },
    },
  });

  assertEquals(evalResult.alerts.length, 0);
  assertEquals(evalResult.dailySummary.severity, "info");
  assertEquals(evalResult.dailySummary.push, false);
  assertEquals(evalResult.dailySummary.title, "Täglicher SMART-Check OK (2 Laufwerke)");
});

Deno.test("evaluateDiskHealth raises warning with push when bad sectors increase", () => {
  const drives: DiskSmartStatus[] = [
    {
      id: "P3_2TB_9551010560126",
      label: "P3 2TB (560126)",
      smartSupported: true,
      smartEnabled: true,
      smartFailing: false,
      badSectors: 27,
      numAttributesFailing: 0,
      numAttributesFailedInThePast: 0,
      temperatureC: 53,
      powerOnHours: 5993,
    },
    {
      id: "RS512GSSD310_EC120202A004298",
      label: "RS512GSSD310 (004298)",
      smartSupported: true,
      smartEnabled: true,
      smartFailing: false,
      badSectors: 0,
      numAttributesFailing: 0,
      numAttributesFailedInThePast: 0,
      temperatureC: 46,
      powerOnHours: 9800,
    },
  ];

  const evalResult = evaluateDiskHealth(drives, {
    drives: {
      P3_2TB_9551010560126: { badSectors: 24, updatedAt: "2026-12-07T07:00:00Z" },
      RS512GSSD310_EC120202A004298: { badSectors: 0, updatedAt: "2026-12-07T07:00:00Z" },
    },
  });

  assertEquals(evalResult.alerts.length, 1);
  assertEquals(evalResult.alerts[0].severity, "warning");
  assertEquals(evalResult.alerts[0].push, true);
  assertEquals(evalResult.dailySummary.title, "Täglicher SMART-Check: Auffälligkeiten bei 1 von 2 Laufwerk(en)");
});
