/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SleipnirEventSeverity } from "@sleipnir/core";
import { getDataDir } from "./config.ts";
import { ingestEvent } from "./events.ts";

export interface DiskSmartStatus {
  id: string;
  label: string;
  smartSupported: boolean;
  smartEnabled: boolean;
  smartFailing: boolean;
  badSectors: number;
  numAttributesFailing: number;
  numAttributesFailedInThePast: number;
  temperatureC: number | null;
  powerOnHours: number | null;
}

export interface DiskBaselineEntry {
  badSectors: number;
  updatedAt: string;
}

export interface DiskSmartState {
  lastDailyRunDate?: string;
  drives: Record<string, DiskBaselineEntry>;
}

export interface DiskHealthAlert {
  key: string;
  severity: SleipnirEventSeverity;
  push: boolean;
  title: string;
  details: string;
}

export interface DiskHealthEvaluation {
  alerts: DiskHealthAlert[];
  dailySummary: {
    severity: SleipnirEventSeverity;
    push: boolean;
    title: string;
    details: string;
  };
  nextDrivesState: Record<string, DiskBaselineEntry>;
}

const UDISKS_DRIVE_PREFIX = "/org/freedesktop/UDisks2/drives/";
const TEMP_WARNING_C = 65;

function readPropValue(data: Record<string, unknown>, key: string): unknown {
  const entry = data[key];
  if (typeof entry !== "object" || entry === null) {
    return undefined;
  }
  return (entry as Record<string, unknown>).data;
}

function readBoolProp(data: Record<string, unknown>, key: string): boolean {
  return readPropValue(data, key) === true;
}

function readNumberProp(data: Record<string, unknown>, key: string): number {
  const val = readPropValue(data, key);
  return typeof val === "number" && Number.isFinite(val) ? val : 0;
}

/** Formatiert einen UDisks2-Drive-Pfad zu einem lesbaren Namen. */
export function formatDriveLabel(objectPathOrId: string): string {
  const rawId = objectPathOrId.startsWith(UDISKS_DRIVE_PREFIX) ? objectPathOrId.slice(UDISKS_DRIVE_PREFIX.length) : objectPathOrId;
  const parts = rawId.split("_");
  if (parts.length <= 1) {
    return rawId;
  }
  const serial = parts[parts.length - 1];
  const model = parts.slice(0, -1).join(" ");
  return `${model} (${serial.slice(-6)})`;
}

/** Parst die JSON-Ausgabe von `busctl --json=short call ... GetAll s org.freedesktop.UDisks2.Drive.Ata`. */
export function parseUdisksAtaProperties(objectPath: string, rawJson: string): DiskSmartStatus | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) {
    return null;
  }

  const dataArr = (parsed as Record<string, unknown>).data;
  if (!Array.isArray(dataArr) || dataArr.length === 0) {
    return null;
  }

  const props = dataArr[0];
  if (typeof props !== "object" || props === null) {
    return null;
  }

  const record = props as Record<string, unknown>;
  const smartSupported = readBoolProp(record, "SmartSupported");
  const smartEnabled = readBoolProp(record, "SmartEnabled");
  if (!smartSupported || !smartEnabled) {
    return null;
  }

  const tempKelvin = readNumberProp(record, "SmartTemperature");
  const temperatureC = tempKelvin > 100 ? Math.round(tempKelvin - 273.15) : null;
  const powerOnSec = readNumberProp(record, "SmartPowerOnSeconds");
  const powerOnHours = powerOnSec > 0 ? Math.round(powerOnSec / 3600) : null;

  const id = objectPath.startsWith(UDISKS_DRIVE_PREFIX) ? objectPath.slice(UDISKS_DRIVE_PREFIX.length) : objectPath;

  return {
    id,
    label: formatDriveLabel(objectPath),
    smartSupported,
    smartEnabled,
    smartFailing: readBoolProp(record, "SmartFailing"),
    badSectors: Math.max(0, Math.round(readNumberProp(record, "SmartNumBadSectors"))),
    numAttributesFailing: Math.max(0, Math.round(readNumberProp(record, "SmartNumAttributesFailing"))),
    numAttributesFailedInThePast: Math.max(0, Math.round(readNumberProp(record, "SmartNumAttributesFailedInThePast"))),
    temperatureC,
    powerOnHours,
  };
}

/** Bewertet alle SMART-Daten gegenüber der gespeicherten Baseline und erzeugt Event-Einträge. */
export function evaluateDiskHealth(
  drives: DiskSmartStatus[],
  previousState: DiskSmartState,
  nowIso = new Date().toISOString(),
): DiskHealthEvaluation {
  const alerts: DiskHealthAlert[] = [];
  const affectedDriveIds = new Set<string>();
  const nextDrivesState: Record<string, DiskBaselineEntry> = { ...previousState.drives };
  const summaryLines: string[] = [];

  for (const drive of drives) {
    const prev = previousState.drives[drive.id];
    const tempText = drive.temperatureC !== null ? `${drive.temperatureC} °C` : "–";
    const hoursText = drive.powerOnHours !== null ? `${drive.powerOnHours} h` : "–";
    const statusFlag = drive.smartFailing || drive.numAttributesFailing > 0 ? "FEHLER" : "OK";

    summaryLines.push(
      `• ${drive.label}: ${statusFlag} | Bad Sectors: ${drive.badSectors} | Temp: ${tempText} | Laufzeit: ${hoursText}`,
    );

    if (drive.smartFailing) {
      affectedDriveIds.add(drive.id);
      alerts.push({
        key: `host-smart-failing-${drive.id}`,
        severity: "critical",
        push: true,
        title: `SMART-Ausfall gemeldet: ${drive.label}`,
        details: `UDisks2 meldet SmartFailing=true (Bad Sectors: ${drive.badSectors}, Temp: ${tempText}).`,
      });
    } else if (drive.numAttributesFailing > 0) {
      affectedDriveIds.add(drive.id);
      alerts.push({
        key: `host-smart-attr-${drive.id}`,
        severity: "critical",
        push: true,
        title: `SMART-Attribut kritisch: ${drive.label}`,
        details: `${drive.numAttributesFailing} SMART-Attribut(e) unter Schwellwert (Bad Sectors: ${drive.badSectors}, Temp: ${tempText}).`,
      });
    } else if (prev && drive.badSectors > prev.badSectors) {
      affectedDriveIds.add(drive.id);
      alerts.push({
        key: `host-smart-bad-sectors-${drive.id}`,
        severity: "warning",
        push: true,
        title: `Defekte Sektoren gestiegen: ${drive.label} (${prev.badSectors} → ${drive.badSectors})`,
        details: `Anstieg um +${drive.badSectors - prev.badSectors} Sektor(en) seit letzter Prüfung (Temp: ${tempText}).`,
      });
    }

    if (drive.temperatureC !== null && drive.temperatureC >= TEMP_WARNING_C) {
      affectedDriveIds.add(drive.id);
      alerts.push({
        key: `host-smart-temp-${drive.id}`,
        severity: "warning",
        push: true,
        title: `Laufwerk warm: ${drive.label} (${drive.temperatureC} °C)`,
        details: `Gemessene Temperatur ${drive.temperatureC} °C liegt über ${TEMP_WARNING_C} °C.`,
      });
    }

    nextDrivesState[drive.id] = {
      badSectors: drive.badSectors,
      updatedAt: nowIso,
    };
  }

  const hasIssues = alerts.length > 0;
  const dailySummary = {
    severity: "info" as SleipnirEventSeverity,
    push: false,
    title: hasIssues
      ? `Täglicher SMART-Check: Auffälligkeiten bei ${affectedDriveIds.size} von ${drives.length} Laufwerk(en)`
      : `Täglicher SMART-Check OK (${drives.length} Laufwerke)`,
    details: summaryLines.join("\n"),
  };

  return { alerts, dailySummary, nextDrivesState };
}

async function listUdisksDrivePaths(): Promise<string[]> {
  try {
    const cmd = new Deno.Command("busctl", {
      args: ["tree", "--list", "org.freedesktop.UDisks2"],
      stdout: "piped",
      stderr: "null",
    });
    const out = await cmd.output();
    if (!out.success) {
      return [];
    }
    const text = new TextDecoder().decode(out.stdout);
    return text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith(UDISKS_DRIVE_PREFIX));
  } catch {
    return [];
  }
}

async function readUdisksAtaDrive(objectPath: string): Promise<DiskSmartStatus | null> {
  try {
    const cmd = new Deno.Command("busctl", {
      args: [
        "--json=short",
        "call",
        "org.freedesktop.UDisks2",
        objectPath,
        "org.freedesktop.DBus.Properties",
        "GetAll",
        "s",
        "org.freedesktop.UDisks2.Drive.Ata",
      ],
      stdout: "piped",
      stderr: "null",
    });
    const out = await cmd.output();
    if (!out.success) {
      return null;
    }
    const raw = new TextDecoder().decode(out.stdout);
    return parseUdisksAtaProperties(objectPath, raw);
  } catch {
    return null;
  }
}

async function loadDiskSmartState(statePath: string): Promise<DiskSmartState> {
  try {
    const raw = await Deno.readTextFile(statePath);
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) {
      return { drives: {} };
    }
    const obj = parsed as Record<string, unknown>;
    const drives = typeof obj.drives === "object" && obj.drives !== null ? (obj.drives as Record<string, DiskBaselineEntry>) : {};
    const lastDailyRunDate = typeof obj.lastDailyRunDate === "string" ? obj.lastDailyRunDate : undefined;
    return { lastDailyRunDate, drives };
  } catch {
    return { drives: {} };
  }
}

async function saveDiskSmartState(statePath: string, state: DiskSmartState): Promise<void> {
  const dir = statePath.slice(0, statePath.lastIndexOf("/"));
  if (dir) {
    await Deno.mkdir(dir, { recursive: true });
  }
  await Deno.writeTextFile(statePath, JSON.stringify(state, null, 2));
}

function getLocalDateKey(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/** Führt den SMART-Check für alle ATA-Laufwerke über UDisks2 aus und meldet Events an Eventmate. */
export async function runDiskHealthCheck(
  options?: {
    onlyIfDueToday?: boolean;
    onNotify?: (eventId: string, title: string, body: string) => Promise<void>;
  },
): Promise<void> {
  const today = getLocalDateKey();
  const statePath = `${getDataDir()}/disk-smart-state.json`;
  const prevState = await loadDiskSmartState(statePath);

  if (options?.onlyIfDueToday && prevState.lastDailyRunDate === today) {
    return;
  }

  const paths = await listUdisksDrivePaths();
  if (paths.length === 0) {
    return;
  }

  const results = await Promise.all(paths.map((p) => readUdisksAtaDrive(p)));
  const drives = results.filter((item): item is DiskSmartStatus => item !== null);
  if (drives.length === 0) {
    return;
  }

  const nowIso = new Date().toISOString();
  const evaluation = evaluateDiskHealth(drives, prevState, nowIso);

  for (const alert of evaluation.alerts) {
    const res = await ingestEvent({
      source: "host",
      severity: alert.severity,
      category: "health",
      title: alert.title,
      details: alert.details,
      dedupeKey: alert.key,
      push: alert.push,
    });
    if (res.shouldNotify && options?.onNotify) {
      await options.onNotify(res.event.id, res.event.title, res.event.details ?? "");
    }
  }

  await ingestEvent({
    source: "host",
    severity: evaluation.dailySummary.severity,
    category: "health",
    title: evaluation.dailySummary.title,
    details: evaluation.dailySummary.details,
    dedupeKey: `host-smart-daily-${today}`,
    push: evaluation.dailySummary.push,
  });

  await saveDiskSmartState(statePath, {
    lastDailyRunDate: today,
    drives: evaluation.nextDrivesState,
  });
}
