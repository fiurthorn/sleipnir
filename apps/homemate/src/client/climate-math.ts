/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { DewPointAssessment, HistoryPoint, HistoryRange, SvgChartGeometry, SvgChartPoint, ZigbeeDeviceInfo } from "./types.ts";

export const HISTORY_RANGE_MS: Record<HistoryRange, number> = {
  "1h": 3600_000,
  "6h": 6 * 3600_000,
  "24h": 24 * 3600_000,
  "7d": 7 * 24 * 3600_000,
};

export const CLIMATE_COLORS = [
  "#f59e0b",
  "#0ea5e9",
  "#10b981",
  "#ec4899",
  "#8b5cf6",
  "#f97316",
  "#14b8a6",
  "#ef4444",
  "#6366f1",
  "#84cc16",
];

const FIELD_LABELS: Record<string, string> = {
  temperature: "Temperatur",
  humidity: "Luftfeuchte",
  pressure: "Luftdruck",
  occupancy: "Bewegung",
  illumination: "Umgebungslicht",
};

const FIELD_UNITS: Record<string, string> = {
  temperature: " °C",
  humidity: " %",
  pressure: " hPa",
};

export function calcDewPoint(tempC: number, humidityPct: number): number | null {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidityPct) || humidityPct <= 0 || humidityPct > 100) {
    return null;
  }
  const a = 17.62;
  const b = 243.12;
  const gamma = Math.log(humidityPct / 100) + (a * tempC) / (b + tempC);
  const denom = a - gamma;
  if (Math.abs(denom) < 1e-6) {
    return null;
  }
  return (b * gamma) / denom;
}

export function assessDeviceDewPoint(device: ZigbeeDeviceInfo): DewPointAssessment | null {
  const temp = device.state?.temperature;
  const hum = device.state?.humidity;
  if (typeof temp !== "number" || typeof hum !== "number") {
    return null;
  }
  const rawTd = typeof device.state?.dew_point === "number" ? device.state.dew_point : calcDewPoint(temp, hum);
  if (rawTd === null) {
    return null;
  }
  const dewPoint = Math.round(rawTd * 10) / 10;
  const spread = Math.round((temp - dewPoint) * 10) / 10;
  if (spread < 2.0) {
    return { dewPoint, spread, status: "Kritisch", badgeClass: "badge-error" };
  }
  if (spread < 4.0) {
    return { dewPoint, spread, status: "Lüften", badgeClass: "badge-warning" };
  }
  return { dewPoint, spread, status: "OK", badgeClass: "badge-success" };
}

export function buildSvgChart(values: number[], timestamps: string[] = []): SvgChartGeometry {
  if (values.length === 0) {
    return { line: "", area: "", lastX: 0, lastY: 0, points: [] };
  }
  const width = 320;
  const height = 110;
  const padY = 12;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const coords: SvgChartPoint[] = values.map((val, idx) => {
    const x = values.length === 1 ? width / 2 : (idx / (values.length - 1)) * width;
    const y = height - padY - ((val - min) / span) * (height - padY * 2);
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      ts: timestamps[idx] ?? "",
      val,
    };
  });

  if (coords.length === 1) {
    const { y } = coords[0];
    return {
      line: `M 0 ${y} L ${width} ${y}`,
      area: `M 0 ${y} L ${width} ${y} L ${width} ${height} L 0 ${height} Z`,
      lastX: width / 2,
      lastY: y,
      points: coords,
    };
  }

  const line = coords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const last = coords[coords.length - 1];
  const first = coords[0];
  const area = `${line} L ${last.x} ${height} L ${first.x} ${height} Z`;
  return { line, area, lastX: last.x, lastY: last.y, points: coords };
}

export function resolveSvgCursorY(event: MouseEvent, height = 200): number | null {
  const target = event.currentTarget;
  if (!(target instanceof Element)) {
    return null;
  }
  const rect = target.getBoundingClientRect();
  if (rect.height <= 0) {
    return null;
  }
  const ratio = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
  return ratio * height;
}

export function resolveSvgCursorX(event: MouseEvent, width = 320): number | null {
  const target = event.currentTarget;
  if (!(target instanceof Element)) {
    return null;
  }
  const rect = target.getBoundingClientRect();
  if (rect.width <= 0) {
    return null;
  }
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  return ratio * width;
}

export function findNearestChartPoint(points: SvgChartPoint[], cursorX: number): SvgChartPoint | null {
  if (points.length === 0) {
    return null;
  }
  let best = points[0];
  let bestDist = Math.abs(points[0].x - cursorX);
  for (let i = 1; i < points.length; i++) {
    const dist = Math.abs(points[i].x - cursorX);
    if (dist < bestDist) {
      best = points[i];
      bestDist = dist;
    }
  }
  return best;
}

export function buildMotionPeaksPath(points: HistoryPoint[], range: HistoryRange): string {
  const width = 320;
  const baseY = 98;
  const peakTopY = 18;
  const endMs = Date.now();
  const rangeMs = HISTORY_RANGE_MS[range] ?? 24 * 3600_000;
  const startMs = endMs - rangeMs;

  const segments: string[] = [`M 0 ${baseY} L ${width} ${baseY}`];
  for (const p of points) {
    if (p.occupancy !== true) {
      continue;
    }
    const ms = Date.parse(p.ts);
    if (!Number.isFinite(ms)) {
      continue;
    }
    const ratio = Math.min(1, Math.max(0, (ms - startMs) / rangeMs));
    const x = Math.round(ratio * width * 10) / 10;
    segments.push(`M ${x} ${baseY} L ${x} ${peakTopY}`);
  }
  return segments.join(" ");
}

export function formatShortTime(ts: string): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) {
    return ts;
  }
  return date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

export function formatFieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

export function formatFieldUnit(field: string): string {
  return FIELD_UNITS[field] ?? "";
}
