/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MCP_ANNOTATIONS, z } from "@sleipnir/core/mcp";
import { cleanupOrphanedSkaldAssets, runSkaldConsistencyCheck } from "../services/consistency.ts";
import {
  deleteCharacter,
  deleteGameMaster,
  deleteLocation,
  deletePersona,
  deleteSession,
  getSession,
  initSkaldStorage,
  listSessions,
  saveSession,
} from "../services/storage.ts";
import { defineSkaldTool } from "./helpers.ts";

/** MCP-Tools für Story-Sessions und Konsistenzprüfung. */
export const SESSION_TOOLS = [
  defineSkaldTool({
    name: "skaldmate_list_sessions",
    description: "Listet alle aktuellen Story-Chats / Sessions in Skaldmate auf.",
    shape: {},
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async () => {
      await initSkaldStorage();
      const items = await listSessions();
      return {
        count: items.length,
        items: items.map((s) => ({
          id: s.id,
          title: s.title,
          locationId: s.locationId,
          characterIds: s.characterIds,
          gameMasterId: s.gameMasterId,
          personaId: s.personaId,
          messageCount: s.messages.length,
          updatedAt: s.updatedAt,
        })),
      };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_get_session",
    description: "Liest Zustand, Besetzung und die letzten Nachrichten einer aktiven Story-Session aus.",
    shape: {
      id: z.string().min(1).describe("ID der Session"),
      tailMessages: z.number().int().min(1).max(40).default(10).describe("Anzahl der letzten Nachrichten"),
    },
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async ({ id, tailMessages }) => {
      await initSkaldStorage();
      const session = await getSession(id);
      if (!session) throw new Error(`Session '${id}' nicht gefunden`);
      return {
        id: session.id,
        title: session.title,
        locationId: session.locationId,
        personaId: session.personaId,
        characterIds: session.characterIds,
        gameMasterId: session.gameMasterId,
        allowExtras: session.allowExtras,
        allowLocations: session.allowLocations,
        storyTime: session.storyTime,
        sceneState: session.sceneState,
        inventory: session.inventory,
        variables: session.variables,
        compressedSummary: session.compressedSummary,
        recentMessages: session.messages.slice(-tailMessages),
      };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_update_session",
    description: "Aktualisiert Parameter, Besetzung, Szenenzustand, Inventar oder Spielleiter-Notizen einer laufenden Story-Session.",
    shape: {
      id: z.string().min(1).describe("ID der laufenden Session"),
      title: z.string().min(1).optional().describe("Neuer Titel der Session"),
      locationId: z.string().min(1).optional().describe("Neue Orts-ID"),
      personaId: z.string().optional().describe("Neue Persona-ID (leer zum Entfernen)"),
      characterIds: z.array(z.string()).optional().describe("Aktualisierte Charakter-IDs der Reisegruppe"),
      gameMasterId: z.string().min(1).optional().describe("Neue Spielleiter-ID"),
      modelId: z.string().optional().describe("Neues Text-Modell (leer für Standard)"),
      imageModelId: z.string().optional().describe("Neues Bild-Modell (leer für Standard)"),
      allowExtras: z.boolean().nullable().optional().describe("Spontane Nebenfiguren (true=Ja, false=Nein, null=Wie Spielleiter)"),
      allowLocations: z.boolean().nullable().optional().describe("Spontane Orte/Schauplätze (true=Ja, false=Nein, null=Wie Spielleiter)"),
      storyTime: z.string().optional().describe("Aktualisierte In-Game-Spielzeit / Datum (z. B. 'Tag 214, 09:30')"),
      sceneState: z.string().optional().describe("Aktualisierter Szenenzustand"),
      inventory: z.array(z.string()).optional().describe("Aktualisierte Inventar-Liste"),
      gmNotes: z.string().optional().describe("Aktualisierte geheime Spielleiter-Notizen"),
    },
    annotations: MCP_ANNOTATIONS.writeIdempotent,
    mutatesData: true,
    execute: async (args) => {
      await initSkaldStorage();
      const existing = await getSession(args.id);
      if (!existing) throw new Error(`Session '${args.id}' nicht gefunden`);
      const nextLocationId = args.locationId ?? existing.locationId;
      const nextPersonaId = args.personaId !== undefined ? args.personaId || undefined : existing.personaId;
      const nextCharacterIds = args.characterIds ?? existing.characterIds;
      const nextInventory = args.inventory ? args.inventory.map((i) => i.trim()).filter(Boolean) : existing.inventory;
      const nextSceneState = args.sceneState ?? existing.sceneState;
      const nextStoryTime = args.storyTime ?? existing.storyTime;
      const contextChanged = nextLocationId !== existing.locationId ||
        nextPersonaId !== existing.personaId ||
        nextSceneState !== existing.sceneState ||
        nextStoryTime !== existing.storyTime ||
        JSON.stringify(nextCharacterIds) !== JSON.stringify(existing.characterIds) ||
        JSON.stringify(nextInventory) !== JSON.stringify(existing.inventory);
      const item = await saveSession({
        ...existing,
        title: args.title ?? existing.title,
        locationId: nextLocationId,
        personaId: nextPersonaId,
        characterIds: nextCharacterIds,
        inventory: nextInventory,
        gmNotes: args.gmNotes ?? existing.gmNotes,
        gameMasterId: args.gameMasterId ?? existing.gameMasterId,
        modelId: args.modelId !== undefined ? args.modelId || undefined : existing.modelId,
        imageModelId: args.imageModelId !== undefined ? args.imageModelId || undefined : existing.imageModelId,
        allowExtras: args.allowExtras === undefined ? existing.allowExtras : (args.allowExtras ?? undefined),
        allowLocations: args.allowLocations === undefined ? existing.allowLocations : (args.allowLocations ?? undefined),
        storyTime: nextStoryTime,
        sceneState: nextSceneState,
        resolvedContext: contextChanged ? "" : existing.resolvedContext,
      });
      return { saved: true, item };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_delete_persona",
    description: "Löscht eine Spieler-Persona dauerhaft.",
    shape: { id: z.string().min(1).describe("ID der Persona") },
    annotations: MCP_ANNOTATIONS.destructive,
    mutatesData: true,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const deleted = await deletePersona(id);
      if (!deleted) throw new Error(`Persona '${id}' nicht gefunden`);
      return { deleted: true, id };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_delete_character",
    description: "Löscht einen Charakter dauerhaft.",
    shape: { id: z.string().min(1).describe("ID des Charakters") },
    annotations: MCP_ANNOTATIONS.destructive,
    mutatesData: true,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const deleted = await deleteCharacter(id);
      if (!deleted) throw new Error(`Charakter '${id}' nicht gefunden`);
      return { deleted: true, id };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_delete_location",
    description: "Löscht einen Ort dauerhaft.",
    shape: { id: z.string().min(1).describe("ID des Orts") },
    annotations: MCP_ANNOTATIONS.destructive,
    mutatesData: true,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const deleted = await deleteLocation(id);
      if (!deleted) throw new Error(`Ort '${id}' nicht gefunden`);
      return { deleted: true, id };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_delete_gamemaster",
    description: "Löscht eine Spielleiter-Stimme dauerhaft.",
    shape: { id: z.string().min(1).describe("ID des GameMasters") },
    annotations: MCP_ANNOTATIONS.destructive,
    mutatesData: true,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const deleted = await deleteGameMaster(id);
      if (!deleted) throw new Error(`GameMaster '${id}' nicht gefunden`);
      return { deleted: true, id };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_delete_session",
    description: "Löscht eine Story-Session dauerhaft.",
    shape: { id: z.string().min(1).describe("ID der Session") },
    annotations: MCP_ANNOTATIONS.destructive,
    mutatesData: true,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const deleted = await deleteSession(id);
      if (!deleted) throw new Error(`Session '${id}' nicht gefunden`);
      return { deleted: true, id };
    },
  }),
  defineSkaldTool({
    name: "skaldmate_check_consistency",
    description: "Prüft alle Beziehungen zwischen Szenen, Chats, Charakteren, Personas, Orten, Spielleitern und Asset-Bildern auf lose Enden.",
    shape: {
      notifyEventmate: z.boolean().optional().describe("Optional: Gefundene Probleme direkt an Eventmate melden"),
    },
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async ({ notifyEventmate }) => {
      return await runSkaldConsistencyCheck({ notifyEventmate });
    },
  }),
  defineSkaldTool({
    name: "skaldmate_cleanup_orphaned_assets",
    description: "Löscht verwaiste Bilddateien im Asset-Ordner, auf die keine Entität und kein Chat mehr verweist.",
    shape: {},
    annotations: MCP_ANNOTATIONS.destructive,
    mutatesData: true,
    execute: async () => {
      return await cleanupOrphanedSkaldAssets();
    },
  }),
];
