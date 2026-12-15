/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { parseSystemctlShowOutput } from "./services.ts";

Deno.test("parseSystemctlShowOutput parses active systemd service state", () => {
  const raw = [
    "MainPID=97604",
    "ActiveState=active",
    "SubState=running",
    "ActiveEnterTimestamp=Sun 2026-12-13 20:09:04 CET",
  ].join("\n");

  const status = parseSystemctlShowOutput(
    { id: "homemate", label: "Homemate", unit: "sleipnir-mate@homemate.service", port: 3009 },
    raw,
  );

  assertEquals(status.id, "homemate");
  assertEquals(status.healthy, true);
  assertEquals(status.activeState, "active");
  assertEquals(status.subState, "running");
  assertEquals(status.pid, 97604);
  assertEquals(typeof status.since, "string");
});

Deno.test("parseSystemctlShowOutput marks failed/inactive service unhealthy", () => {
  const raw = [
    "MainPID=0",
    "ActiveState=failed",
    "SubState=failed",
    "ActiveEnterTimestamp=",
  ].join("\n");

  const status = parseSystemctlShowOutput(
    { id: "scanmate", label: "Scanmate", unit: "sleipnir-mate@scanmate.service", port: 3004 },
    raw,
  );

  assertEquals(status.healthy, false);
  assertEquals(status.pid, null);
  assertEquals(status.since, null);
});
