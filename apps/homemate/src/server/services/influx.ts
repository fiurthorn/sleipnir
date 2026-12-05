/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { EventSink, MetricValue, TelemetryEvent } from "../domain/types.ts";
import type { InfluxConfig } from "./config.ts";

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

/** Formatiert ein TelemetryEvent in eine gültige InfluxDB-Line-Protocol-Zeile. */
export function formatInfluxLine(measurement: string, event: TelemetryEvent): string | null {
  const entries = Object.entries(event.metrics);
  if (entries.length === 0) {
    return null;
  }

  const m = escapeMeasurement(measurement);
  const tags = [
    `ieee=${escapeTagValue(event.ieeeAddr)}`,
    `device=${escapeTagValue(event.friendlyName || event.ieeeAddr)}`,
    `model=${escapeTagValue(event.modelId || "unknown")}`,
    `type=${escapeTagValue(event.type)}`,
  ].join(",");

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
}
