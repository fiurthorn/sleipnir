/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { z } from "zod";

export const permitJoinSchema = z.object({
  seconds: z.number().int().min(0).max(254).default(60),
});

export const deviceCommandSchema = z.object({
  state: z.enum(["ON", "OFF", "TOGGLE"]).optional(),
  brightness: z.number().min(0).max(254).optional(),
  color_temp: z.number().min(150).max(500).optional(),
});

export const deviceMetadataSchema = z.object({
  friendlyName: z.string().trim().min(1).max(80),
  room: z.string().trim().max(50).optional(),
});

export const historyRangeSchema = z.enum(["1h", "6h", "24h", "7d"]);

export type DeviceCommand = z.infer<typeof deviceCommandSchema>;
export type DeviceMetadataInput = z.infer<typeof deviceMetadataSchema>;
export type HistoryRange = z.infer<typeof historyRangeSchema>;

export interface HistoryPoint {
  ts: string;
  temperature?: number;
  humidity?: number;
}

export interface DeviceMetadata {
  friendlyName: string;
  room?: string;
}

export type MetricValue = string | number | boolean;

export interface TelemetryEvent {
  id: string;
  ts: string;
  ieeeAddr: string;
  friendlyName: string;
  room?: string;
  modelId: string;
  vendor: string;
  type: "telemetry" | "joined" | "interview" | "command" | "system";
  metrics: Record<string, MetricValue>;
}

export interface ZigbeeDeviceInfo {
  ieeeAddr: string;
  friendlyName: string;
  room: string;
  type: string;
  vendor: string;
  modelId: string;
  manufacturerName: string;
  powerSource: string;
  interviewCompleted: boolean;
  lastSeen: string | null;
  state: Record<string, MetricValue>;
}

export interface HubStatus {
  zigbee: {
    connected: boolean;
    connecting: boolean;
    host: string;
    port: number;
    adapter: "zstack" | "ember";
    permitJoinRemaining: number;
    lastError: string | null;
  };
  influx: {
    enabled: boolean;
    url: string;
    bucket: string;
    writtenCount: number;
    failedCount: number;
    lastError: string | null;
  };
  matter: {
    enabled: boolean;
    running: boolean;
    commissioned: boolean;
    vendorId: string;
    productId: string;
    port: number;
    qrPairingCode: string | null;
    manualPairingCode: string | null;
    qrDataUrl: string | null;
    bridgedCount: number;
    lastError: string | null;
  };
  deviceCount: number;
}

/** Abstrakte Senke für eingehende Zigbee-Events (Clean Architecture Outbound-Port). */
export interface EventSink {
  write(event: TelemetryEvent): Promise<void>;
}
