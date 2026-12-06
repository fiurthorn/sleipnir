/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { EventSink, HistoryPoint, HistoryRange, MetricValue, TelemetryEvent } from "../domain/types.ts";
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

  const points: HistoryPoint[] = [];
  for (const line of lines) {
    const cols = line.split(",");
    if (cols.includes("_time")) {
      timeIdx = cols.indexOf("_time");
      tempIdx = cols.indexOf("temperature");
      humIdx = cols.indexOf("humidity");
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
    if (point.temperature !== undefined || point.humidity !== undefined) {
      points.push(point);
    }
  }
  return points;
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

  async queryHistory(ieeeAddr: string, range: HistoryRange): Promise<HistoryPoint[]> {
    if (!this.config.enabled) {
      return [];
    }

    const window = RANGE_WINDOWS[range];
    const flux = [
      `from(bucket: "${escapeFluxString(this.config.bucket)}")`,
      `  |> range(start: -${range})`,
      `  |> filter(fn: (r) => r._measurement == "${escapeFluxString(this.config.measurement)}" and r.ieee == "${
        escapeFluxString(ieeeAddr)
      }" and (r._field == "temperature" or r._field == "humidity"))`,
      `  |> group(columns: ["_field"])`,
      `  |> aggregateWindow(every: ${window}, fn: mean, createEmpty: false)`,
      `  |> pivot(rowKey: ["_time"], columnKey: ["_field"], valueColumn: "_value")`,
      `  |> sort(columns: ["_time"])`,
    ].join("\n");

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

    const csv = await response.text();
    return parseInfluxHistoryCsv(csv);
  }
}
