/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MCP_ANNOTATIONS, z } from "@sleipnir/core/mcp";
import { getLocation, initSkaldStorage, listLocations, saveLocation } from "../services/storage.ts";
import { defineSkaldTool, findExistingByIdOrName } from "./helpers.ts";

/** MCP-Tools für Orte, Spielleiter und Szenen-Vorlagen. */
export const WORLD_SCENE_TOOLS = [
  defineSkaldTool({
    name: "skaldmate_list_locations",
    description: "Listet alle Orte / Locations in Skaldmate inkl. Hierarchie (parentId) und Bewohnern auf.",
    shape: {},
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async () => {
      await initSkaldStorage();
      const items = await listLocations();
      return {
        count: items.length,
        items: items.map((l) => ({
          id: l.id,
          name: l.name,
          parentId: l.parentId,
          residentIds: l.residentIds,
          connectedLocationIds: l.connectedLocationIds,
          updatedAt: l.updatedAt,
        })),
      };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_get_location",
    description: "Liest einen Ort anhand seiner ID vollständig aus (Beschreibung, Atmosphäre, Details, Karte).",
    shape: {
      id: z.string().min(1).describe("ID des Ortes (z. B. 'stadt')"),
    },
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const item = await getLocation(id);
      if (!item) throw new Error(`Ort '${id}' nicht gefunden`);
      return { item };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_save_location",
    description: "Legt einen neuen Ort an oder aktualisiert einen bestehenden Ort in Skaldmate.",
    shape: {
      id: z.string().optional().describe("Optionale ID; wenn leer, wird ein Slug aus dem Namen erzeugt"),
      name: z.string().min(1).describe("Name des Ortes"),
      parentId: z.string().optional().describe("Optionale ID eines übergeordneten Ortes"),
      residentIds: z.array(z.string()).optional().describe("Optionale IDs von Charakteren, die hier wohnen/anwesend sind"),
      connectedLocationIds: z.array(z.string()).optional().describe("Optionale Portal- / Fernverbindungs-Orts-IDs (z. B. Weltenübergang)"),
      description: z.string().optional().describe("Ortsbeschreibung"),
      atmosphere: z.string().optional().describe("Atmosphäre & Stimmung"),
      details: z.string().optional().describe("Konkrete Details / Requisiten vor Ort"),
      openingMessage: z.string().optional().describe("Optionale Eröffnungsnachricht bei Chat-Start an diesem Ort"),
      defaultSceneState: z.string().optional().describe("Standard-Szenenzustand für diesen Ort"),
      imagePrompt: z.string().optional().describe("Englischer Bild-Prompt für das Ortsbild"),
      mapPrompt: z.string().optional().describe("Englischer Grundriss-/Karten-Prompt"),
    },
    annotations: MCP_ANNOTATIONS.writeIdempotent,
    mutatesData: true,
    execute: async (args) => {
      await initSkaldStorage();
      const existing = await findExistingByIdOrName(args.id, args.name, "loc", getLocation, listLocations, (l) => l.name);
      const item = await saveLocation({
        id: existing?.id ?? args.id ?? "",
        name: args.name,
        parentId: args.parentId ?? existing?.parentId,
        residentIds: args.residentIds ?? existing?.residentIds ?? [],
        connectedLocationIds: args.connectedLocationIds ?? existing?.connectedLocationIds ?? [],
        description: args.description ?? existing?.description ?? "",
        atmosphere: args.atmosphere ?? existing?.atmosphere ?? "",
        details: args.details ?? existing?.details ?? "",
        openingMessage: args.openingMessage ?? existing?.openingMessage ?? "",
        defaultSceneState: args.defaultSceneState ?? existing?.defaultSceneState ?? "",
        imagePrompt: args.imagePrompt ?? existing?.imagePrompt ?? "",
        imageFile: existing?.imageFile,
        mapPrompt: args.mapPrompt ?? existing?.mapPrompt ?? "",
        mapFile: existing?.mapFile,
      });
      return { saved: true, item };
    },
  }),
  // --- SESSIONS (READ-ONLY CONTEXT) ---
];
