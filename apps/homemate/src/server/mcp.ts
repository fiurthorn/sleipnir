/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { VERSION } from "@sleipnir/core";
import { MCP_ANNOTATIONS, McpServer } from "@sleipnir/core/mcp";
import { z } from "zod";
import { climateFieldSchema, deviceCommandSchema, deviceMetadataSchema, historyRangeSchema, permitJoinSchema, ruleSchema } from "./domain/types.ts";
import { getZigbeeService } from "./services/zigbee.ts";

/** Erstellt den Homemate MCP-Server mit Parität zu den REST-Endpunkten. */
export function createHomemateMcpServer(): McpServer {
  const server = new McpServer({
    name: "homemate",
    version: VERSION,
  });

  server.registerTool(
    "homemate_status",
    {
      description: "Liefert den aktuellen Verbindungsstatus des Zigbee-Hubs (SLZB-06U) und der InfluxDB.",
      inputSchema: {},
      annotations: MCP_ANNOTATIONS.readOnly,
    },
    () => {
      return {
        content: [{ type: "text", text: JSON.stringify(getZigbeeService().getStatus(), null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_list_devices",
    {
      description: "Listet alle gepairten Zigbee-Geräte inkl. letztem bekannten Zustand auf.",
      inputSchema: {},
      annotations: MCP_ANNOTATIONS.readOnly,
    },
    () => {
      return {
        content: [{ type: "text", text: JSON.stringify({ devices: getZigbeeService().listDevices() }, null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_list_events",
    {
      description: "Gibt die letzten empfangenen Zigbee-Telemetrie- und System-Events zurück.",
      inputSchema: {
        limit: z.number().int().min(1).max(100).optional().describe("Anzahl Events (Standard: 25)"),
      },
      annotations: MCP_ANNOTATIONS.readOnly,
    },
    ({ limit }) => {
      return {
        content: [{ type: "text", text: JSON.stringify({ events: getZigbeeService().listEvents(limit ?? 25) }, null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_permit_join",
    {
      description: "Aktiviert oder beendet den Zigbee-Anlernmodus (Permit Join) für neue Geräte.",
      inputSchema: permitJoinSchema.shape,
      annotations: MCP_ANNOTATIONS.write,
    },
    async ({ seconds }) => {
      const result = await getZigbeeService().permitJoin(seconds);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_send_command",
    {
      description: "Sendet einen Steuerbefehl (z. B. state ON/OFF/TOGGLE, brightness) an ein Zigbee-Gerät.",
      inputSchema: {
        ieeeAddr: z.string().min(1).describe("IEEE-Adresse des Zigbee-Geräts"),
        ...deviceCommandSchema.shape,
      },
      annotations: MCP_ANNOTATIONS.write,
    },
    async ({ ieeeAddr, state, brightness, color_temp }) => {
      const result = await getZigbeeService().sendCommand(ieeeAddr, { state, brightness, color_temp });
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_rename_device",
    {
      description: "Vergibt einen sprechenden Namen (friendlyName) und optional einen Raum für ein Zigbee-Gerät.",
      inputSchema: {
        ieeeAddr: z.string().min(1).describe("IEEE-Adresse des Zigbee-Geräts"),
        ...deviceMetadataSchema.shape,
      },
      annotations: MCP_ANNOTATIONS.write,
    },
    async ({ ieeeAddr, friendlyName, room }) => {
      const metadata = await getZigbeeService().updateDeviceMetadata(ieeeAddr, { friendlyName, room });
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true, ieeeAddr, ...metadata }, null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_device_history",
    {
      description: "Lädt historische Temperatur- und Luftfeuchtigkeitswerte eines Geräts aus InfluxDB.",
      inputSchema: {
        ieeeAddr: z.string().min(1).describe("IEEE-Adresse des Zigbee-Geräts"),
        range: historyRangeSchema.optional().describe("Zeitraum: 1h, 6h, 24h (Standard) oder 7d"),
      },
      annotations: MCP_ANNOTATIONS.readOnly,
    },
    async ({ ieeeAddr, range }) => {
      const selectedRange = range ?? "24h";
      const points = await getZigbeeService().getDeviceHistory(ieeeAddr, selectedRange);
      return {
        content: [{ type: "text", text: JSON.stringify({ ieeeAddr, range: selectedRange, points }, null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_climate_history",
    {
      description: "Lädt historische Temperatur- oder Luftfeuchte-Kurven aller Räume/Sensoren aus InfluxDB für das Hausklima-Diagramm.",
      inputSchema: {
        range: historyRangeSchema.optional().describe("Zeitraum: 1h, 6h, 24h (Standard) oder 7d"),
        field: climateFieldSchema.optional().describe("Messfeld: temperature (Standard), humidity oder dew_point"),
      },
      annotations: MCP_ANNOTATIONS.readOnly,
    },
    async ({ range, field }) => {
      const selectedRange = range ?? "24h";
      const selectedField = field ?? "temperature";
      const series = await getZigbeeService().getClimateHistory(selectedRange, selectedField);
      return {
        content: [{ type: "text", text: JSON.stringify({ range: selectedRange, field: selectedField, series }, null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_list_rules",
    {
      description: "Listet alle konfigurierten Automatisierungsregeln (rules.yaml) auf.",
      inputSchema: {},
      annotations: MCP_ANNOTATIONS.readOnly,
    },
    () => {
      return {
        content: [{ type: "text", text: JSON.stringify({ rules: getZigbeeService().listRules() }, null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_save_rule",
    {
      description: "Erstellt oder aktualisiert eine Automatisierungsregel in rules.yaml.",
      inputSchema: ruleSchema.shape,
      annotations: MCP_ANNOTATIONS.write,
    },
    async (input) => {
      const rule = await getZigbeeService().saveRule(input);
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true, rule }, null, 2) }],
      };
    },
  );

  server.registerTool(
    "homemate_delete_rule",
    {
      description: "Löscht eine Automatisierungsregel anhand ihrer ID.",
      inputSchema: {
        id: z.string().min(1).describe("Regel-ID"),
      },
      annotations: MCP_ANNOTATIONS.write,
    },
    async ({ id }) => {
      const removed = await getZigbeeService().deleteRule(id);
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: removed, id }, null, 2) }],
      };
    },
  );

  return server;
}
