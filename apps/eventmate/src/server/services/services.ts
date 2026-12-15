/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { z } from "zod";

export const managedServiceIdSchema = z.enum([
  "homemate",
  "notemate",
  "scanmate",
  "agentmate",
  "skaldmate",
  "schattenbild",
  "eventmate",
]);

export type ManagedServiceId = z.infer<typeof managedServiceIdSchema>;

export interface ManagedServiceDefinition {
  id: ManagedServiceId;
  label: string;
  unit: string;
  port: number;
}

export interface ManagedServiceStatus {
  id: ManagedServiceId;
  label: string;
  unit: string;
  port: number;
  activeState: string;
  subState: string;
  healthy: boolean;
  pid: number | null;
  since: string | null;
}

const MANAGED_SERVICES: readonly ManagedServiceDefinition[] = [
  { id: "homemate", label: "Homemate", unit: "sleipnir-mate@homemate.service", port: 3009 },
  { id: "notemate", label: "Notemate", unit: "sleipnir-mate@notemate.service", port: 3003 },
  { id: "scanmate", label: "Scanmate", unit: "sleipnir-mate@scanmate.service", port: 3004 },
  { id: "agentmate", label: "Agentmate", unit: "sleipnir-mate@agentmate.service", port: 3005 },
  { id: "eventmate", label: "Eventmate", unit: "sleipnir-mate@eventmate.service", port: 3008 },
  { id: "skaldmate", label: "Skaldmate", unit: "sleipnir-mate@skaldmate.service", port: 3006 },
  { id: "schattenbild", label: "Schattenbild", unit: "sleipnir-mate@schattenbild.service", port: 3007 },
];

export function parseSystemctlShowOutput(
  def: ManagedServiceDefinition,
  raw: string,
): ManagedServiceStatus {
  const props = new Map<string, string>();
  for (const line of raw.split(/\r?\n/)) {
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) {
      continue;
    }
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (key) {
      props.set(key, val);
    }
  }

  const activeState = props.get("ActiveState") || "unknown";
  const subState = props.get("SubState") || "unknown";
  const rawPid = Number(props.get("MainPID") ?? "0");
  const pid = Number.isInteger(rawPid) && rawPid > 0 ? rawPid : null;
  const rawSince = props.get("ActiveEnterTimestamp") || "";
  const normalizedSince = rawSince
    .replace(/^[A-Za-z]{3}\s+/, "")
    .replace(/\s+UTC$/, "Z")
    .replace(/\s+CET$/, "+01:00")
    .replace(/\s+CEST$/, "+02:00")
    .replace(" ", "T");
  const parsedSinceMs = normalizedSince ? Date.parse(normalizedSince) : NaN;
  const since = Number.isFinite(parsedSinceMs) ? new Date(parsedSinceMs).toISOString() : null;

  return {
    id: def.id,
    label: def.label,
    unit: def.unit,
    port: def.port,
    activeState,
    subState,
    healthy: activeState === "active",
    pid,
    since,
  };
}

async function querySystemdUnit(def: ManagedServiceDefinition): Promise<ManagedServiceStatus> {
  try {
    const cmd = new Deno.Command("systemctl", {
      args: [
        "--user",
        "show",
        def.unit,
        "--timestamp=utc",
        "--property=ActiveState,SubState,MainPID,ActiveEnterTimestamp",
      ],
      stdout: "piped",
      stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) {
      return {
        id: def.id,
        label: def.label,
        unit: def.unit,
        port: def.port,
        activeState: "unavailable",
        subState: "unavailable",
        healthy: false,
        pid: null,
        since: null,
      };
    }
    const text = new TextDecoder().decode(out.stdout);
    return parseSystemctlShowOutput(def, text);
  } catch {
    return {
      id: def.id,
      label: def.label,
      unit: def.unit,
      port: def.port,
      activeState: "unavailable",
      subState: "unavailable",
      healthy: false,
      pid: null,
      since: null,
    };
  }
}

async function execSystemctlRestart(unit: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const cmd = new Deno.Command("systemctl", {
      args: ["--user", "restart", unit],
      stdout: "piped",
      stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) {
      const errText = new TextDecoder().decode(out.stderr).trim();
      return { ok: false, error: errText || `systemctl exited with ${out.code}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Liefert den Live-Status aller verwalteten Sleipnir-Dienste. */
export async function listManagedServices(): Promise<ManagedServiceStatus[]> {
  return await Promise.all(MANAGED_SERVICES.map((def) => querySystemdUnit(def)));
}

/** Startet einen verwalteten Sleipnir-Dienst über `systemctl --user restart` neu. */
export async function restartManagedService(
  id: ManagedServiceId,
): Promise<{ ok: true; selfRestart: boolean; service: ManagedServiceStatus } | { ok: false; error: string }> {
  const def = MANAGED_SERVICES.find((s) => s.id === id);
  if (!def) {
    return { ok: false, error: `Unbekannter Dienst '${id}'` };
  }

  if (def.id === "eventmate") {
    setTimeout(() => {
      void execSystemctlRestart(def.unit);
    }, 250);
    const current = await querySystemdUnit(def);
    return { ok: true, selfRestart: true, service: current };
  }

  const res = await execSystemctlRestart(def.unit);
  if (!res.ok) {
    return { ok: false, error: res.error ?? `Restart von ${def.unit} fehlgeschlagen` };
  }

  const updated = await querySystemdUnit(def);
  return { ok: true, selfRestart: false, service: updated };
}
