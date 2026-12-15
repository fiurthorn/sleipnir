/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { ClimateField, ClimateSeriesPoint, EventSink, HistoryPoint, HistoryRange, MetricValue, TelemetryEvent } from "../domain/types.ts";
import type { InfluxConfig } from "./config.ts";

const RANGE_WINDOWS: Record<HistoryRange, string> = {
  "1h": "1m",
  "6h": "5m",
  "24h": "15m",
  "7d": "1h",
};

function escapeFluxString(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/** Parst die pivotierte CSV-Antwort von InfluxDB v2 in HistoryPoints (inkl. Multi-Table-Header-Support). */
export function parseInfluxHistoryCsv(csv: string): HistoryPoint[] {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length < 2) {
    return [];
  }

  let timeIdx = -1;
  let tempIdx = -1;
  let humIdx = -1;
  let presIdx = -1;
  let occIdx = -1;
  let illumIdx = -1;
  let stateIdx = -1;

  const points: HistoryPoint[] = [];
  for (const line of lines) {
    const cols = line.split(",");
    if (cols.includes("_time")) {
      timeIdx = cols.indexOf("_time");
      tempIdx = cols.indexOf("temperature");
      humIdx = cols.indexOf("humidity");
      presIdx = cols.indexOf("pressure");
      occIdx = cols.indexOf("occupancy");
      illumIdx = cols.indexOf("illumination");
      stateIdx = cols.indexOf("state");
      continue;
    }

    if (timeIdx === -1) {
      continue;
    }
    const ts = cols[timeIdx]?.trim();
    if (!ts) {
      continue;
    }

    const point: HistoryPoint = { ts };
    if (tempIdx !== -1 && cols[tempIdx]) {
      const val = Number(cols[tempIdx]);
      if (Number.isFinite(val)) {
        point.temperature = Math.round(val * 100) / 100;
      }
    }
    if (humIdx !== -1 && cols[humIdx]) {
      const val = Number(cols[humIdx]);
      if (Number.isFinite(val)) {
        point.humidity = Math.round(val * 100) / 100;
      }
    }
    if (presIdx !== -1 && cols[presIdx]) {
      const val = Number(cols[presIdx]);
      if (Number.isFinite(val)) {
        point.pressure = Math.round(val * 100) / 100;
      }
    }
    if (occIdx !== -1 && cols[occIdx]) {
      const raw = cols[occIdx].trim().toLowerCase();
      if (raw === "true" || raw === "false") {
        point.occupancy = raw === "true";
      }
    }
    if (illumIdx !== -1 && cols[illumIdx]?.trim()) {
      point.illumination = cols[illumIdx].trim();
    }
    if (stateIdx !== -1 && cols[stateIdx]?.trim()) {
      point.state = cols[stateIdx].trim();
    }
    if (
      point.temperature !== undefined ||
      point.humidity !== undefined ||
      point.pressure !== undefined ||
      point.occupancy !== undefined ||
      point.illumination !== undefined ||
      point.state !== undefined
    ) {
      points.push(point);
    }
  }
  return points;
}

/** Parst nicht-pivotierte InfluxDB-v2-CSV-Antworten gruppiert nach `ieee` in Zeitreihen. */
export function parseInfluxClimateCsv(csv: string): Map<string, ClimateSeriesPoint[]> {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const result = new Map<string, ClimateSeriesPoint[]>();
  if (lines.length < 2) {
    return result;
  }

  let timeIdx = -1;
  let ieeeIdx = -1;
  let valueIdx = -1;

  for (const line of lines) {
    const cols = line.split(",");
    if (cols.includes("_time") && cols.includes("_value")) {
      timeIdx = cols.indexOf("_time");
      ieeeIdx = cols.indexOf("ieee");
      valueIdx = cols.indexOf("_value");
      continue;
    }

    if (timeIdx === -1 || ieeeIdx === -1 || valueIdx === -1) {
      continue;
    }

    const ts = cols[timeIdx]?.trim();
    const ieee = cols[ieeeIdx]?.trim();
    const rawVal = cols[valueIdx]?.trim();
    if (!ts || !ieee || !rawVal) {
      continue;
    }

    const num = Number(rawVal);
    if (!Number.isFinite(num)) {
      continue;
    }

    const list = result.get(ieee) ?? [];
    list.push({ ts, value: Math.round(num * 100) / 100 });
    result.set(ieee, list);
  }

  for (const list of result.values()) {
    list.sort((a, b) => a.ts.localeCompare(b.ts));
  }
  return result;
}

function escapeTagValue(value: string): string {
  return value.replace(/([, =\\])/g, "\\$1");
}

function escapeMeasurement(value: string): string {
  return value.replace(/([, \\])/g, "\\$1");
}

function formatFieldValue(value: MetricValue): string {
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "0";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  const escaped = value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${escaped}"`;
}

const IGNORED_TELEMETRY_FIELDS = new Set([
  "modelId",
  "manufacturerName",
  "powerSource",
  "zclVersion",
  "appVersion",
  "stackVersion",
  "hwVersion",
  "dateCode",
  "swBuildId",
  "checkinInterval",
]);

/** Formatiert ein TelemetryEvent in eine gültige InfluxDB-Line-Protocol-Zeile. */
export function formatInfluxLine(measurement: string, event: TelemetryEvent): string | null {
  const entries = Object.entries(event.metrics).filter(([key]) => !IGNORED_TELEMETRY_FIELDS.has(key));
  if (entries.length === 0) {
    return null;
  }

  const m = escapeMeasurement(measurement);
  const tagParts = [
    `ieee=${escapeTagValue(event.ieeeAddr)}`,
    `device=${escapeTagValue(event.friendlyName || event.ieeeAddr)}`,
    `model=${escapeTagValue(event.modelId || "unknown")}`,
    `type=${escapeTagValue(event.type)}`,
  ];
  if (event.room) {
    tagParts.push(`room=${escapeTagValue(event.room)}`);
  }
  const tags = tagParts.join(",");

  const fields = entries
    .map(([key, val]) => `${escapeTagValue(key)}=${formatFieldValue(val)}`)
    .join(",");

  const tsMs = Date.parse(event.ts);
  const timestamp = Number.isFinite(tsMs) ? tsMs : Date.now();
  return `${m},${tags} ${fields} ${timestamp}`;
}

export class InfluxDbSink implements EventSink {
  private writtenCount = 0;
  private failedCount = 0;
  private lastError: string | null = null;

  constructor(private readonly config: InfluxConfig) {}

  getStats(): {
    enabled: boolean;
    url: string;
    bucket: string;
    writtenCount: number;
    failedCount: number;
    lastError: string | null;
  } {
    return {
      enabled: this.config.enabled,
      url: this.config.url,
      bucket: this.config.bucket,
      writtenCount: this.writtenCount,
      failedCount: this.failedCount,
      lastError: this.lastError,
    };
  }

  async write(event: TelemetryEvent): Promise<void> {
    if (!this.config.enabled) {
      return;
    }

    const line = formatInfluxLine(this.config.measurement, event);
    if (!line) {
      return;
    }

    const endpoint = `${this.config.url}/api/v2/write?org=${encodeURIComponent(this.config.org)}&bucket=${
      encodeURIComponent(this.config.bucket)
    }&precision=ms`;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Authorization": `Token ${this.config.token}`,
          "Content-Type": "text/plain; charset=utf-8",
        },
        body: line,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        this.failedCount += 1;
        this.lastError = `HTTP ${response.status}: ${text.slice(0, 160)}`;
        return;
      }

      this.writtenCount += 1;
      this.lastError = null;
    } catch (error) {
      this.failedCount += 1;
      this.lastError = error instanceof Error ? error.message : String(error);
    }
  }

  private async fetchFluxCsv(flux: string): Promise<string> {
    const endpoint = `${this.config.url}/api/v2/query?org=${encodeURIComponent(this.config.org)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": `Token ${this.config.token}`,
        "Content-Type": "application/vnd.flux",
        "Accept": "application/csv",
      },
      body: flux,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`InfluxDB Query fehlgeschlagen (HTTP ${response.status}): ${text.slice(0, 160)}`);
    }

    return await response.text();
  }

  private async runFluxQuery(flux: string): Promise<HistoryPoint[]> {
    const csv = await this.fetchFluxCsv(flux);
    return parseInfluxHistoryCsv(csv);
  }

  async queryClimateHistory(range: HistoryRange, field: ClimateField = "temperature"): Promise<Map<string, ClimateSeriesPoint[]>> {
    if (!this.config.enabled) {
      return new Map();
    }

    const window = RANGE_WINDOWS[range];
    const measurement = escapeFluxString(this.config.measurement);
    const bucket = escapeFluxString(this.config.bucket);
    const safeField = escapeFluxString(field);

    const flux = [
      `from(bucket: "${bucket}")`,
      `  |> range(start: -${range})`,
      `  |> filter(fn: (r) => r._measurement == "${measurement}" and r._field == "${safeField}")`,
      `  |> group(columns: ["ieee"])`,
      `  |> aggregateWindow(every: ${window}, fn: mean, createEmpty: false)`,
      `  |> sort(columns: ["_time"])`,
    ].join("\n");

    const csv = await this.fetchFluxCsv(flux);
    return parseInfluxClimateCsv(csv);
  }

  async queryHistory(ieeeAddr: string, range: HistoryRange): Promise<HistoryPoint[]> {
    if (!this.config.enabled) {
      return [];
    }

    const window = RANGE_WINDOWS[range];
    const measurement = escapeFluxString(this.config.measurement);
    const ieee = escapeFluxString(ieeeAddr);
    const bucket = escapeFluxString(this.config.bucket);

    const numericFlux = [
      `from(bucket: "${bucket}")`,
      `  |> range(start: -${range})`,
      `  |> filter(fn: (r) => r._measurement == "${measurement}" and r.ieee == "${ieee}" and (r._field == "temperature" or r._field == "humidity" or r._field == "pressure"))`,
      `  |> group(columns: ["_field"])`,
      `  |> aggregateWindow(every: ${window}, fn: mean, createEmpty: false)`,
      `  |> pivot(rowKey: ["_time"], columnKey: ["_field"], valueColumn: "_value")`,
      `  |> sort(columns: ["_time"])`,
    ].join("\n");

    const stateFlux = [
      `from(bucket: "${bucket}")`,
      `  |> range(start: -${range})`,
      `  |> filter(fn: (r) => r._measurement == "${measurement}" and r.ieee == "${ieee}" and (r._field == "occupancy" or r._field == "illumination" or r._field == "state"))`,
      `  |> group(columns: ["_field"])`,
      `  |> pivot(rowKey: ["_time"], columnKey: ["_field"], valueColumn: "_value")`,
      `  |> sort(columns: ["_time"])`,
      `  |> limit(n: 300)`,
    ].join("\n");

    const [numericPoints, statePoints] = await Promise.all([
      this.runFluxQuery(numericFlux),
      this.runFluxQuery(stateFlux),
    ]);

    const merged = new Map<string, HistoryPoint>();
    for (const p of [...numericPoints, ...statePoints]) {
      const existing = merged.get(p.ts);
      merged.set(p.ts, existing ? { ...existing, ...p } : p);
    }

    return [...merged.values()].sort((a, b) => a.ts.localeCompare(b.ts));
  }
}
