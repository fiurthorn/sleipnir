/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { mcpError, mcpJson, McpServer, z } from "@sleipnir/core/mcp";
import { tool, type ToolSet } from "ai";
import { VERSION } from "../../../../packages/sleipnir/src/version.g.ts";
import { CHAR_PERSONA_TOOLS } from "./mcp/char-persona-tools.ts";
import { findExistingByIdOrName } from "./mcp/helpers.ts";
import { SESSION_TOOLS } from "./mcp/session-tools.ts";
import { WORLD_SCENE_TOOLS } from "./mcp/world-scene-tools.ts";
import { saveDataUrlAsAsset } from "./services/image.ts";
import {
  getCharacter,
  getLocation,
  getPersona,
  initSkaldStorage,
  listCharacters,
  listLocations,
  listPersonas,
  saveCharacter,
  saveLocation,
  savePersona,
} from "./services/storage.ts";

const SKALD_TOOLS = [
  ...CHAR_PERSONA_TOOLS,
  ...WORLD_SCENE_TOOLS,
  ...SESSION_TOOLS,
];

export const SKALD_MUTATING_TOOL_NAMES = new Set([
  ...SKALD_TOOLS.filter((t) => t.mutatesData).map((t) => t.name),
  "skaldmate_assign_uploaded_image",
]);

/**
 * Creates a configured Skaldmate MCP server exposing read/write tools for
 * scenes, characters, game masters, personas, locations, and session context.
 */
export function createSkaldmateMcpServer(): McpServer {
  const server = new McpServer({
    name: "skaldmate",
    version: VERSION,
  });

  for (const def of SKALD_TOOLS) {
    server.tool(
      def.name,
      def.description,
      def.shape,
      def.annotations,
      async (args: Record<string, unknown>) => {
        try {
          const result = await def.execute(args as never);
          return mcpJson(result);
        } catch (err) {
          return mcpError(err instanceof Error ? err.message : "Skaldmate-Tool-Fehler");
        }
      },
    );
  }

  return server;
}

/**
 * Creates AI SDK tool bindings backed by the exact same Skaldmate MCP tool
 * definitions so the internal Workshop chat is context-aware and can read/create entities.
 */
export function createSkaldmateWorkshopTools(options?: { latestUploadedImage?: string }): ToolSet {
  const tools: ToolSet = {};
  for (const def of SKALD_TOOLS) {
    tools[def.name] = tool({
      description: def.description,
      inputSchema: z.object(def.shape),
      execute: async (args) => {
        try {
          return await def.execute(args as never);
        } catch (err) {
          return { error: err instanceof Error ? err.message : "Skaldmate-Tool-Fehler" };
        }
      },
    });
  }

  if (options?.latestUploadedImage) {
    const uploadedDataUrl = options.latestUploadedImage;
    tools["skaldmate_assign_uploaded_image"] = tool({
      description:
        "Ordnet das zuletzt im Werkstatt-Chat hochgeladene Bild einem Charakter, einer Persona oder einem Ort als Portrait/Bild zu und speichert es.",
      inputSchema: z.object({
        targetType: z
          .enum(["character", "persona", "location"])
          .default("character")
          .describe("Ziel-Typ ('character', 'persona' oder 'location')"),
        targetId: z.string().min(1).describe("ID oder Name des Ziel-Eintrags"),
      }),
      execute: async ({ targetType, targetId }) => {
        try {
          await initSkaldStorage();
          if (targetType === "character") {
            const target = await findExistingByIdOrName(targetId, targetId, "char", getCharacter, listCharacters, (c) => c.name);
            if (!target) return { error: `Charakter '${targetId}' nicht gefunden.` };
            const fileName = await saveDataUrlAsAsset(uploadedDataUrl, `characters/${target.id}/char-${target.id}`);
            const updated = await saveCharacter({ ...target, portraitFile: fileName });
            return { assigned: true, targetType, targetId: updated.id, targetName: updated.name, fileName };
          }
          if (targetType === "persona") {
            const target = await findExistingByIdOrName(targetId, targetId, "persona", getPersona, listPersonas, (p) => p.name);
            if (!target) return { error: `Persona '${targetId}' nicht gefunden.` };
            const fileName = await saveDataUrlAsAsset(uploadedDataUrl, `personas/${target.id}/persona-${target.id}`);
            const updated = await savePersona({ ...target, portraitFile: fileName });
            return { assigned: true, targetType, targetId: updated.id, targetName: updated.name, fileName };
          }
          const target = await findExistingByIdOrName(targetId, targetId, "loc", getLocation, listLocations, (l) => l.name);
          if (!target) return { error: `Ort '${targetId}' nicht gefunden.` };
          const fileName = await saveDataUrlAsAsset(uploadedDataUrl, `locations/${target.id}/loc-${target.id}`);
          const updated = await saveLocation({ ...target, imageFile: fileName });
          return { assigned: true, targetType, targetId: updated.id, targetName: updated.name, fileName };
        } catch (err) {
          return { error: err instanceof Error ? err.message : "Bild konnte nicht zugeordnet werden" };
        }
      },
    });
  }

  return tools;
}
