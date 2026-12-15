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
export const climateFieldSchema = z.enum(["temperature", "humidity", "dew_point"]);

export type DeviceCommand = z.infer<typeof deviceCommandSchema>;
export type DeviceMetadataInput = z.infer<typeof deviceMetadataSchema>;
export type HistoryRange = z.infer<typeof historyRangeSchema>;
export type ClimateField = z.infer<typeof climateFieldSchema>;

export const ruleConditionSchema = z.object({
  field: z.string().trim().min(1).max(64),
  gt: z.number().optional(),
  lt: z.number().optional(),
  gte: z.number().optional(),
  lte: z.number().optional(),
  eq: z.union([z.string(), z.number(), z.boolean()]).optional(),
  neq: z.union([z.string(), z.number(), z.boolean()]).optional(),
});

export const ruleEventmateActionSchema = z.object({
  type: z.literal("eventmate"),
  severity: z.enum(["info", "warning", "error", "critical"]).default("warning"),
  push: z.boolean().optional(),
  title: z.string().trim().min(1).max(200),
  details: z.string().max(1000).optional(),
});

export const ruleZigbeeActionSchema = z.object({
  type: z.literal("zigbee_command"),
  ieee: z.string().trim().min(1).optional(),
  state: z.enum(["ON", "OFF", "TOGGLE"]).optional(),
  brightness: z.number().min(0).max(254).optional(),
});

export const ruleActionSchema = z.discriminatedUnion("type", [
  ruleEventmateActionSchema,
  ruleZigbeeActionSchema,
]);

export const ruleSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  enabled: z.boolean().default(true),
  match: z.object({
    ieee: z.string().trim().min(1).optional(),
    room: z.string().trim().min(1).optional(),
  }),
  when: z.object({
    all: z.array(ruleConditionSchema).optional(),
    any: z.array(ruleConditionSchema).optional(),
  }),
  cooldownMinutes: z.number().min(0).max(10080).default(30),
  then: z.array(ruleActionSchema).min(1),
});

export type RuleCondition = z.infer<typeof ruleConditionSchema>;
export type RuleAction = z.infer<typeof ruleActionSchema>;
export type RuleDefinition = z.infer<typeof ruleSchema>;

export interface HistoryPoint {
  ts: string;
  temperature?: number;
  humidity?: number;
  pressure?: number;
  occupancy?: boolean;
  illumination?: string;
  state?: string;
}

export interface ClimateSeriesPoint {
  ts: string;
  value: number;
}

export interface ClimateSeries {
  ieeeAddr: string;
  friendlyName: string;
  room: string;
  label: string;
  points: ClimateSeriesPoint[];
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
