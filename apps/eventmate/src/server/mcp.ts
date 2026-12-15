/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MCP_ANNOTATIONS, McpServer } from "@sleipnir/core/mcp";
import { VERSION } from "@sleipnir/core";
import { z } from "zod";
import {
  deleteEventById,
  eventCategorySchema,
  eventInputSchema,
  eventSeveritySchema,
  eventStatusSchema,
  ingestEvent,
  listEvents,
  updateEventStatus,
} from "./services/events.ts";
import { sendWebPushToAll } from "./services/push.ts";
import { getTelemetrySnapshot } from "./services/telemetry.ts";
import { listManagedServices, managedServiceIdSchema, restartManagedService } from "./services/services.ts";

/** Erstellt den Eventmate MCP-Server mit Parität zu den REST-Endpunkten. */
export function createEventmateMcpServer(): McpServer {
  const server = new McpServer({
    name: "eventmate",
    version: VERSION,
  });

  server.registerTool(
    "eventmate_list_events",
    {
      description: "Listet System-, Konsistenz- und Home-Events aus Eventmate inkl. Zählern nach Status.",
      inputSchema: {
        status: eventStatusSchema.optional().describe("Optionaler Status-Filter: open, acknowledged, archived"),
        severity: eventSeveritySchema.optional().describe("Optionaler Schweregrad: info, warning, error, critical"),
        category: eventCategorySchema.optional().describe("Optionale Kategorie: health, error, consistency, system, home"),
        source: z.string().optional().describe("Optionale Quell-App (z. B. skaldmate, homemate, host)"),
      },
      annotations: MCP_ANNOTATIONS.readOnly,
    },
    async ({ status, severity, category, source }) => {
      const data = await listEvents({ status, severity, category, source });
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    },
  );

  server.registerTool(
    "eventmate_report_event",
    {
      description: "Meldet ein neues technisches Event (Fehler, Warnung, Konsistenzproblem, Home-Alarm) an Eventmate.",
      inputSchema: eventInputSchema.shape,
      annotations: MCP_ANNOTATIONS.write,
    },
    async (input) => {
      const res = await ingestEvent(input);
      if (res.shouldNotify) {
        void sendWebPushToAll({
          title: `[${res.event.source}] ${res.event.title}`,
          body: res.event.details ?? "Bitte in Eventmate prüfen.",
          tag: res.event.dedupeKey ?? res.event.id,
          url: `./?event=${encodeURIComponent(res.event.id)}`,
        });
      }
      return {
        content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
      };
    },
  );

  server.registerTool(
    "eventmate_set_event_status",
    {
      description: "Ändert den Status eines Events auf 'open', 'acknowledged' oder 'archived'.",
      inputSchema: {
        id: z.string().min(1).describe("Event-ID"),
        status: eventStatusSchema.describe("Neuer Status"),
      },
      annotations: MCP_ANNOTATIONS.writeIdempotent,
    },
    async ({ id, status }) => {
      const updated = await updateEventStatus(id, status);
      if (!updated) {
        return {
          isError: true,
          content: [{ type: "text", text: `Event '${id}' nicht gefunden.` }],
        };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(updated, null, 2) }],
      };
    },
  );

  server.registerTool(
    "eventmate_delete_event",
    {
      description: "Löscht ein Event dauerhaft aus Eventmate.",
      inputSchema: {
        id: z.string().min(1).describe("Event-ID"),
      },
      annotations: MCP_ANNOTATIONS.destructive,
    },
    async ({ id }) => {
      const deleted = await deleteEventById(id);
      if (!deleted) {
        return {
          isError: true,
          content: [{ type: "text", text: `Event '${id}' nicht gefunden.` }],
        };
      }
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true, id }) }],
      };
    },
  );

  server.registerTool(
    "eventmate_get_telemetry",
    {
      description: "Liefert aktuelle CPU-Load, RAM- und Festplattenauslastung des Servers sowie den Verlauf.",
      inputSchema: {},
      annotations: MCP_ANNOTATIONS.readOnly,
    },
    async () => {
      const snapshot = await getTelemetrySnapshot();
      return {
        content: [{ type: "text", text: JSON.stringify(snapshot, null, 2) }],
      };
    },
  );

  server.registerTool(
    "eventmate_list_services",
    {
      description: "Liefert den Live-Status (systemd active/failed, PID, Uptime) aller verwalteten Sleipnir-Dienste.",
      inputSchema: {},
      annotations: MCP_ANNOTATIONS.readOnly,
    },
    async () => {
      const services = await listManagedServices();
      return {
        content: [{ type: "text", text: JSON.stringify({ services }, null, 2) }],
      };
    },
  );

  server.registerTool(
    "eventmate_restart_service",
    {
      description:
        "Startet einen der verwalteten Sleipnir-Dienste (homemate, notemate, scanmate, agentmate, eventmate, skaldmate, schattenbild) neu.",
      inputSchema: {
        id: managedServiceIdSchema.describe("Dienst-ID"),
      },
      annotations: MCP_ANNOTATIONS.write,
    },
    async ({ id }) => {
      const res = await restartManagedService(id);
      if (!res.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: res.error }],
        };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
      };
    },
  );

  return server;
}
