/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { DeviceMetadata, MetricValue } from "../domain/types.ts";

/** Dateibasierter Store für sprechende Gerätenamen und Räume (`data/devices.json`). */
export class DeviceConfigStore {
  private readonly filePath: string;
  private entries = new Map<string, DeviceMetadata>();

  constructor(dataDir: string) {
    this.filePath = `${dataDir}/devices.json`;
  }

  async load(): Promise<void> {
    try {
      const raw = await Deno.readTextFile(this.filePath);
      const parsed = JSON.parse(raw) as Record<string, DeviceMetadata>;
      if (!parsed || typeof parsed !== "object") {
        return;
      }
      this.entries.clear();
      for (const [ieeeAddr, meta] of Object.entries(parsed)) {
        if (meta && typeof meta.friendlyName === "string" && meta.friendlyName.trim()) {
          this.entries.set(ieeeAddr, {
            friendlyName: meta.friendlyName.trim(),
            room: typeof meta.room === "string" && meta.room.trim() ? meta.room.trim() : undefined,
          });
        }
      }
    } catch (error) {
      if (!(error instanceof Deno.errors.NotFound)) {
        console.warn("[Homemate] Konnte devices.json nicht laden:", error);
      }
    }
  }

  get(ieeeAddr: string): DeviceMetadata | undefined {
    return this.entries.get(ieeeAddr);
  }

  async set(ieeeAddr: string, meta: DeviceMetadata): Promise<DeviceMetadata> {
    const normalized: DeviceMetadata = {
      friendlyName: meta.friendlyName.trim(),
      room: meta.room?.trim() ? meta.room.trim() : undefined,
    };
    this.entries.set(ieeeAddr, normalized);
    await this.persist();
    return normalized;
  }

  private async persist(): Promise<void> {
    const obj: Record<string, DeviceMetadata> = {};
    for (const [key, value] of this.entries.entries()) {
      obj[key] = value;
    }
    await Deno.writeTextFile(this.filePath, `${JSON.stringify(obj, null, 2)}\n`);
  }
}

/** Persistiert den letzten bekannten Gerätezustand (`data/states.json`) für schnelle Restarts & Matter-Sync. */
export class DeviceStateStore {
  private readonly filePath: string;

  constructor(dataDir: string) {
    this.filePath = `${dataDir}/states.json`;
  }

  async load(): Promise<Map<string, Record<string, MetricValue>>> {
    const result = new Map<string, Record<string, MetricValue>>();
    try {
      const raw = await Deno.readTextFile(this.filePath);
      const parsed = JSON.parse(raw) as Record<string, Record<string, MetricValue>>;
      if (!parsed || typeof parsed !== "object") {
        return result;
      }
      for (const [ieeeAddr, state] of Object.entries(parsed)) {
        if (state && typeof state === "object") {
          result.set(ieeeAddr, state);
        }
      }
    } catch (error) {
      if (!(error instanceof Deno.errors.NotFound)) {
        console.warn("[Homemate] Konnte states.json nicht laden:", error);
      }
    }
    return result;
  }

  async save(states: Map<string, Record<string, MetricValue>>): Promise<void> {
    const obj: Record<string, Record<string, MetricValue>> = {};
    for (const [key, value] of states.entries()) {
      obj[key] = value;
    }
    await Deno.writeTextFile(this.filePath, `${JSON.stringify(obj, null, 2)}\n`);
  }
}
