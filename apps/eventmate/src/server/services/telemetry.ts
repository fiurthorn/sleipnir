/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ingestEvent } from "./events.ts";

export interface TelemetrySample {
  ts: string;
  hostname: string;
  load1: number;
  load5: number;
  load15: number;
  cpuCount: number;
  memTotalMb: number;
  memUsedMb: number;
  memPercent: number;
  diskMount: string;
  diskTotalGb: number;
  diskUsedGb: number;
  diskPercent: number;
}

const MAX_HISTORY = 60;
const history: TelemetrySample[] = [];

async function readDiskUsage(path = "/"): Promise<{ mount: string; totalGb: number; usedGb: number; percent: number }> {
  try {
    const cmd = new Deno.Command("df", {
      args: ["-kP", path],
      stdout: "piped",
      stderr: "null",
    });
    const out = await cmd.output();
    if (!out.success) {
      return { mount: path, totalGb: 0, usedGb: 0, percent: 0 };
    }
    const text = new TextDecoder().decode(out.stdout).trim();
    const lines = text.split("\n");
    if (lines.length < 2) {
      return { mount: path, totalGb: 0, usedGb: 0, percent: 0 };
    }
    const cols = lines[1].trim().split(/\s+/);
    const totalKb = Number(cols[1]) || 0;
    const usedKb = Number(cols[2]) || 0;
    const percentRaw = (cols[4] ?? "0").replace("%", "");
    const percent = Number(percentRaw) || (totalKb > 0 ? Math.round((usedKb / totalKb) * 100) : 0);
    const mount = cols[5] ?? path;
    return {
      mount,
      totalGb: Math.round((totalKb / (1024 * 1024)) * 10) / 10,
      usedGb: Math.round((usedKb / (1024 * 1024)) * 10) / 10,
      percent,
    };
  } catch {
    return { mount: path, totalGb: 0, usedGb: 0, percent: 0 };
  }
}

/** Erfasst aktuelle CPU-, RAM- und Disk-Metriken des Host-Systems. */
export async function collectTelemetrySample(): Promise<TelemetrySample> {
  const [load1, load5, load15] = Deno.loadavg();
  const mem = Deno.systemMemoryInfo();
  const cpuCount = navigator.hardwareConcurrency || 1;
  const disk = await readDiskUsage("/");

  const memTotalMb = Math.round(mem.total / (1024 * 1024));
  const memAvailMb = Math.round((mem.available || mem.free) / (1024 * 1024));
  const memUsedMb = Math.max(0, memTotalMb - memAvailMb);
  const memPercent = memTotalMb > 0 ? Math.round((memUsedMb / memTotalMb) * 100) : 0;

  let hostname = "sleipnir-host";
  try {
    hostname = Deno.hostname();
  } catch {
    // Fallback behalten
  }

  const sample: TelemetrySample = {
    ts: new Date().toISOString(),
    hostname,
    load1: Math.round(load1 * 100) / 100,
    load5: Math.round(load5 * 100) / 100,
    load15: Math.round(load15 * 100) / 100,
    cpuCount,
    memTotalMb,
    memUsedMb,
    memPercent,
    diskMount: disk.mount,
    diskTotalGb: disk.totalGb,
    diskUsedGb: disk.usedGb,
    diskPercent: disk.percent,
  };

  history.push(sample);
  if (history.length > MAX_HISTORY) {
    history.shift();
  }

  return sample;
}

/** Prüft System-Schwellwerte und meldet bei Überschreitung ein dedupliziertes Event. */
export async function evaluateTelemetryAlerts(
  sample: TelemetrySample,
  onNotify?: (eventId: string, title: string, body: string) => Promise<void>,
): Promise<void> {
  const alerts: Array<{ key: string; severity: "warning" | "critical"; title: string; details: string }> = [];

  if (sample.diskPercent >= 92) {
    alerts.push({
      key: "host-disk-high",
      severity: "critical",
      title: `Festplatte kritisch voll (${sample.diskPercent}%)`,
      details: `${sample.diskUsedGb} GB von ${sample.diskTotalGb} GB auf ${sample.diskMount} belegt.`,
    });
  } else if (sample.diskPercent >= 85) {
    alerts.push({
      key: "host-disk-high",
      severity: "warning",
      title: `Festplattenauslastung hoch (${sample.diskPercent}%)`,
      details: `${sample.diskUsedGb} GB von ${sample.diskTotalGb} GB auf ${sample.diskMount} belegt.`,
    });
  }

  if (sample.memPercent >= 92) {
    alerts.push({
      key: "host-mem-high",
      severity: "critical",
      title: `Arbeitsspeicher kritisch (${sample.memPercent}%)`,
      details: `${sample.memUsedMb} MB von ${sample.memTotalMb} MB RAM belegt.`,
    });
  }

  if (sample.load1 >= sample.cpuCount * 2.5) {
    alerts.push({
      key: "host-cpu-load",
      severity: "warning",
      title: `Hohe System-Last (Load ${sample.load1})`,
      details: `1-Minuten-Load ${sample.load1} bei ${sample.cpuCount} CPU-Kernen.`,
    });
  }

  for (const alert of alerts) {
    const res = await ingestEvent({
      source: "host",
      severity: alert.severity,
      category: "system",
      title: alert.title,
      details: alert.details,
      dedupeKey: alert.key,
    });
    if (res.shouldNotify && onNotify) {
      await onNotify(res.event.id, res.event.title, res.event.details ?? "");
    }
  }
}

/** Liefert den aktuellen Snapshot sowie die letzten Verlaufswerte. */
export async function getTelemetrySnapshot(): Promise<{ current: TelemetrySample; history: TelemetrySample[] }> {
  const current = history.length > 0 ? history[history.length - 1] : await collectTelemetrySample();
  return { current, history: [...history] };
}
