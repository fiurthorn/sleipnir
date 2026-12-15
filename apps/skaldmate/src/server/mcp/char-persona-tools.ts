/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MCP_ANNOTATIONS, z } from "@sleipnir/core/mcp";
import { resolveSkaldId } from "../services/lookup.ts";
import {
  deleteScene,
  getCharacter,
  getGameMaster,
  getPersona,
  getScene,
  initSkaldStorage,
  listCharacters,
  listGameMasters,
  listPersonas,
  listScenes,
  saveCharacter,
  saveGameMaster,
  savePersona,
  saveScene,
} from "../services/storage.ts";
import { defineSkaldTool, findExistingByIdOrName, normalizeStringList, normalizeVoiceGender } from "./helpers.ts";

/** MCP-Tools für Charaktere und Spieler-Personas. */
export const CHAR_PERSONA_TOOLS = [
  // --- CROSS-DOMAIN LOOKUP ---
  defineSkaldTool({
    name: "skaldmate_lookup_id",
    description:
      "Löst eine beliebige Skaldmate-ID über alle Domänen (scene, character, gamemaster, persona, location, session) auf und gibt Domäne, Speicherort (location) und vollständigen Inhalt zurück.",
    shape: {
      id: z.string().min(1).describe("Beliebige Skaldmate-ID (z. B. Charakter-, Orts-, Szenen- oder Session-ID)"),
    },
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async ({ id }) => {
      return await resolveSkaldId(id);
    },
  }),

  // --- SCENES ---
  defineSkaldTool({
    name: "skaldmate_list_scenes",
    description: "Listet alle gespeicherten Szenen-Vorlagen in Skaldmate auf.",
    shape: {},
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async () => {
      await initSkaldStorage();
      const items = await listScenes();
      return {
        count: items.length,
        items: items.map((s) => ({
          id: s.id,
          title: s.title,
          locationId: s.locationId,
          personaId: s.personaId,
          characterIds: s.characterIds,
          gameMasterId: s.gameMasterId,
          modelId: s.modelId,
          updatedAt: s.updatedAt,
        })),
      };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_get_scene",
    description: "Liest eine Szenen-Vorlage anhand ihrer ID vollständig aus.",
    shape: {
      id: z.string().min(1).describe("ID der Szene (z. B. 'tf')"),
    },
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const item = await getScene(id);
      if (!item) throw new Error(`Szene '${id}' nicht gefunden`);
      return { item };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_save_scene",
    description: "Legt eine neue Szenen-Vorlage an oder aktualisiert eine bestehende Szene.",
    shape: {
      id: z.string().optional().describe("Optionale ID; wenn leer, wird ein Slug aus dem Titel erzeugt"),
      title: z.string().min(1).optional().describe("Titel der Szene (erforderlich bei Neuanlage)"),
      locationId: z.string().optional().describe("ID des Start-Ortes (aus skaldmate_list_locations; erforderlich bei Neuanlage)"),
      personaId: z.string().optional().describe("Optionale ID der Spieler-Persona"),
      characterIds: z.union([z.array(z.string()), z.string()]).optional().describe("Liste der beteiligten Charakter-IDs"),
      gameMasterId: z.string().optional().describe("ID des Spielleiters (Standard bei Neuanlage: 'chronist')"),
      modelId: z.string().optional().describe("Optionales Text-Modell (z. B. 'venice:google-gemma-4-31b-it')"),
      imageModelId: z.string().optional().describe("Optionales Bild-Modell"),
      allowExtras: z.boolean().nullable().optional().describe(
        "Spontane Statisten/Nebenfiguren erlauben (true=Ja, false=Nein, null/weggelassen=Wie Spielleiter)",
      ),
      allowLocations: z.boolean().nullable().optional().describe(
        "Spontane Orte/Schauplätze erstellen erlauben (true=Ja, false=Nein, null/weggelassen=Wie Spielleiter)",
      ),
      storyTime: z.string().optional().describe("Optionale Start-Spielzeit / Datum (z. B. 'Tag 214, 08:15 (Morgen)')"),
      sceneState: z.string().optional().describe("Initialer Szenenzustand"),
      inventory: z.union([z.array(z.string()), z.string()]).optional().describe("Start-Inventar / Tascheninhalt der Szene"),
      gmNotes: z.string().optional().describe("Geheime Spielleiter-Notizen"),
      openingMessage: z.string().optional().describe("Optionale Eröffnungsnachricht der Szene"),
    },
    annotations: MCP_ANNOTATIONS.writeIdempotent,
    mutatesData: true,
    execute: async (args) => {
      await initSkaldStorage();
      const existing = await findExistingByIdOrName(args.id, args.title, "scene", getScene, listScenes, (s) => s.title);
      const title = args.title ?? existing?.title;
      if (!title) throw new Error("title ist beim Neuanlegen einer Szene erforderlich");
      const locationId = args.locationId ?? existing?.locationId;
      if (!locationId) throw new Error("locationId ist beim Neuanlegen einer Szene erforderlich");
      const item = await saveScene({
        id: existing?.id ?? args.id ?? "",
        title,
        locationId,
        personaId: args.personaId ?? existing?.personaId,
        characterIds: normalizeStringList(args.characterIds) ?? existing?.characterIds ?? [],
        gameMasterId: args.gameMasterId ?? existing?.gameMasterId ?? "chronist",
        modelId: args.modelId ?? existing?.modelId,
        imageModelId: args.imageModelId ?? existing?.imageModelId,
        allowExtras: args.allowExtras === undefined ? existing?.allowExtras : (args.allowExtras ?? undefined),
        allowLocations: args.allowLocations === undefined ? existing?.allowLocations : (args.allowLocations ?? undefined),
        storyTime: args.storyTime ?? existing?.storyTime ?? "",
        sceneState: args.sceneState ?? existing?.sceneState ?? "",
        inventory: normalizeStringList(args.inventory) ?? existing?.inventory ?? [],
        gmNotes: args.gmNotes ?? existing?.gmNotes ?? "",
        openingMessage: args.openingMessage ?? existing?.openingMessage ?? "",
      });
      return { saved: true, item };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_delete_scene",
    description: "Löscht eine Szenen-Vorlage anhand ihrer ID.",
    shape: {
      id: z.string().min(1).describe("ID der zu löschenden Szene"),
    },
    annotations: MCP_ANNOTATIONS.destructive,
    mutatesData: true,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const deleted = await deleteScene(id);
      if (!deleted) throw new Error(`Szene '${id}' nicht gefunden`);
      return { deleted: true, id };
    },
  }),

  // --- CHARACTERS ---
  defineSkaldTool({
    name: "skaldmate_list_characters",
    description: "Listet alle Charaktere (Begleiter/NSCs) in Skaldmate auf.",
    shape: {},
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async () => {
      await initSkaldStorage();
      const items = await listCharacters();
      return {
        count: items.length,
        items: items.map((c) => ({
          id: c.id,
          name: c.name,
          role: c.role,
          clan: c.clan,
          tags: c.tags,
          modelId: c.modelId,
          updatedAt: c.updatedAt,
        })),
      };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_get_character",
    description:
      "Liest einen Charakter anhand seiner ID oder seines exakten Namens vollständig aus (inkl. Aussehen, Persönlichkeit, Ziele, Sprechstil, Makros).",
    shape: {
      id: z.string().min(1).describe("ID oder exakter Name des Charakters (z. B. 'sandra' oder 'Elena Nightshade')"),
    },
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const item = await findExistingByIdOrName(id, undefined, "char", getCharacter, listCharacters, (c) => c.name);
      if (!item) throw new Error(`Charakter '${id}' nicht gefunden`);
      return { item };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_save_character",
    description: "Legt einen neuen Charakter an oder aktualisiert einen bestehenden Charakter in Skaldmate.",
    shape: {
      id: z.string().optional().describe("Optionale ID; bei Teil-Updates bestehender Charaktere genügt die ID"),
      name: z.string().min(1).optional().describe("Name des Charakters (erforderlich bei Neuanlage)"),
      role: z.string().optional().describe("Rolle / Archetyp (z. B. 'Geschäftsfrau, Rivalin')"),
      clan: z.string().optional().describe("Optionale Clan- / Fraktions-Zugehörigkeit (rein informativ)"),
      tags: z.union([z.array(z.string()), z.string()]).optional().describe("Optionale Tags/Kategorien (z. B. ['fantasy', 'nsfw', 'naga'])"),
      inventory: z.union([z.array(z.string()), z.string()]).optional().describe("Mitgeführtes Inventar / Ausrüstung (z. B. ['Bogen', 'Köcher'])"),
      appearance: z.string().optional().describe("Aussehen & Kleidung (unterstützt Makros wie {{random:...}}, {{rand:...}})"),
      personality: z.string().optional().describe("Persönlichkeit & Wesenszüge"),
      goals: z.string().optional().describe("Aktuelle Ziele & Motivation"),
      speechStyle: z.string().optional().describe("Sprechstil & Tonfall"),
      greeting: z.string().optional().describe("Optionale Begrüßung bei Szenenstart"),
      exampleDialogue: z.string().optional().describe("Optionale Beispielsätze"),
      relationships: z.string().optional().describe("Beziehungen zu anderen Figuren/Orten"),
      portraitPrompt: z.string().optional().describe("Englischer Bild-Prompt für das Charakter-Portrait"),
      voiceGender: z.string().nullable().optional().describe("Stimm-Geschlecht für Browser-TTS ('female', 'male' oder '')"),
      modelId: z.string().nullable().optional().describe("Optionales Text-Modell speziell für diesen Charakter"),
    },
    annotations: MCP_ANNOTATIONS.writeIdempotent,
    mutatesData: true,
    execute: async (args) => {
      await initSkaldStorage();
      const existing = await findExistingByIdOrName(args.id, args.name, "char", getCharacter, listCharacters, (c) => c.name);
      const name = args.name ?? existing?.name;
      if (!name) throw new Error("name ist beim Neuanlegen eines Charakters erforderlich");
      const item = await saveCharacter({
        id: existing?.id ?? args.id ?? "",
        name,
        role: args.role ?? existing?.role ?? "",
        clan: args.clan ?? existing?.clan ?? "",
        tags: normalizeStringList(args.tags) ?? existing?.tags ?? [],
        inventory: normalizeStringList(args.inventory) ?? existing?.inventory ?? [],
        appearance: args.appearance ?? existing?.appearance ?? "",
        personality: args.personality ?? existing?.personality ?? "",
        goals: args.goals ?? existing?.goals ?? "",
        speechStyle: args.speechStyle ?? existing?.speechStyle ?? "",
        greeting: args.greeting ?? existing?.greeting ?? "",
        exampleDialogue: args.exampleDialogue ?? existing?.exampleDialogue ?? "",
        relationships: args.relationships ?? existing?.relationships ?? "",
        portraitPrompt: args.portraitPrompt ?? existing?.portraitPrompt ?? "",
        voiceGender: normalizeVoiceGender(args.voiceGender) ?? existing?.voiceGender ?? "",
        modelId: args.modelId === null ? undefined : (args.modelId ?? existing?.modelId),
        portraitFile: existing?.portraitFile,
      });
      return { saved: true, item };
    },
  }),

  // --- GAME MASTERS ---
  defineSkaldTool({
    name: "skaldmate_list_gamemasters",
    description: "Listet alle Spielleiter (Erzähler/Regie) in Skaldmate auf.",
    shape: {},
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async () => {
      await initSkaldStorage();
      const items = await listGameMasters();
      return {
        count: items.length,
        items: items.map((g) => ({
          id: g.id,
          name: g.name,
          style: g.style,
          narrationFrequency: g.narrationFrequency,
          modelId: g.modelId,
          updatedAt: g.updatedAt,
        })),
      };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_get_gamemaster",
    description: "Liest einen Spielleiter anhand seiner ID vollständig aus (inkl. System-Prompt).",
    shape: {
      id: z.string().min(1).describe("ID des Spielleiters (z. B. 'chronist', 'sikra')"),
    },
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const item = await getGameMaster(id);
      if (!item) throw new Error(`Spielleiter '${id}' nicht gefunden`);
      return { item };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_save_gamemaster",
    description: "Legt einen neuen Spielleiter an oder aktualisiert einen bestehenden Spielleiter.",
    shape: {
      id: z.string().optional().describe("Optionale ID; wenn leer, wird ein Slug aus dem Namen erzeugt"),
      name: z.string().min(1).describe("Name des Spielleiters"),
      style: z.string().optional().describe("Erzählstil (z. B. 'noir, spannend, atmosphärisch')"),
      narrationFrequency: z.enum(["immer", "dann_und_wann", "nur_bei_aenderungen"]).optional()
        .describe("Wie häufig der Spielleiter eingreift"),
      systemPrompt: z.string().optional().describe("Regie-Anweisung / System-Prompt für den Spielleiter"),
      voiceGender: z.enum(["", "female", "male"]).optional().describe("Stimm-Geschlecht für Browser-TTS ('female', 'male' oder '')"),
      modelId: z.string().optional().describe("Optionales Text-Modell für diesen Spielleiter"),
      allowExtras: z.boolean().optional().describe("Darf der Spielleiter spontane Statisten/Nebenfiguren spawnen? (Standard: true)"),
      allowLocations: z.boolean().optional().describe("Darf der Spielleiter spontane Orte/Schauplätze erstellen? (Standard: true)"),
    },
    annotations: MCP_ANNOTATIONS.writeIdempotent,
    mutatesData: true,
    execute: async (args) => {
      await initSkaldStorage();
      const existing = await findExistingByIdOrName(args.id, args.name, "gm", getGameMaster, listGameMasters, (g) => g.name);
      const item = await saveGameMaster({
        id: existing?.id ?? args.id ?? "",
        name: args.name,
        style: args.style ?? existing?.style ?? "neutral",
        narrationFrequency: args.narrationFrequency ?? existing?.narrationFrequency ?? "dann_und_wann",
        systemPrompt: args.systemPrompt ?? existing?.systemPrompt ?? "",
        voiceGender: args.voiceGender ?? existing?.voiceGender ?? "",
        modelId: args.modelId ?? existing?.modelId,
        allowExtras: args.allowExtras ?? existing?.allowExtras ?? true,
        allowLocations: args.allowLocations ?? existing?.allowLocations ?? true,
      });
      return { saved: true, item };
    },
  }),

  // --- PERSONAS ---
  defineSkaldTool({
    name: "skaldmate_list_personas",
    description: "Listet alle Spieler-Persönlichkeiten (Personas) in Skaldmate auf.",
    shape: {},
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async () => {
      await initSkaldStorage();
      const items = await listPersonas();
      return {
        count: items.length,
        items: items.map((p) => ({
          id: p.id,
          name: p.name,
          role: p.role,
          isDefault: p.isDefault,
          updatedAt: p.updatedAt,
        })),
      };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_get_persona",
    description: "Liest eine Spieler-Persona anhand ihrer ID vollständig aus.",
    shape: {
      id: z.string().min(1).describe("ID der Persona"),
    },
    annotations: MCP_ANNOTATIONS.readOnly,
    execute: async ({ id }) => {
      await initSkaldStorage();
      const item = await getPersona(id);
      if (!item) throw new Error(`Persona '${id}' nicht gefunden`);
      return { item };
    },
  }),

  defineSkaldTool({
    name: "skaldmate_save_persona",
    description: "Legt eine neue Spieler-Persönlichkeit (Persona) an oder aktualisiert eine bestehende.",
    shape: {
      id: z.string().optional().describe("Optionale ID; wenn leer, wird ein Slug aus dem Namen erzeugt"),
      name: z.string().min(1).describe("Name der Persona"),
      role: z.string().optional().describe("Rolle / Beruf / Titel"),
      appearance: z.string().optional().describe("Aussehen der Spielerfigur"),
      traits: z.string().optional().describe("Eigenschaften / Wesenszüge"),
      background: z.string().optional().describe("Hintergrundgeschichte"),
      voiceGender: z.enum(["", "female", "male"]).optional().describe("Stimm-Geschlecht für Browser-TTS ('female', 'male' oder '')"),
      isDefault: z.boolean().optional().describe("Als Standard-Persona markieren"),
    },
    annotations: MCP_ANNOTATIONS.writeIdempotent,
    mutatesData: true,
    execute: async (args) => {
      await initSkaldStorage();
      const existing = await findExistingByIdOrName(args.id, args.name, "persona", getPersona, listPersonas, (p) => p.name);
      const item = await savePersona({
        id: existing?.id ?? args.id ?? "",
        name: args.name,
        role: args.role ?? existing?.role ?? "",
        appearance: args.appearance ?? existing?.appearance ?? "",
        traits: args.traits ?? existing?.traits ?? "",
        background: args.background ?? existing?.background ?? "",
        voiceGender: args.voiceGender ?? existing?.voiceGender ?? "",
        portraitFile: existing?.portraitFile,
        isDefault: args.isDefault ?? existing?.isDefault ?? false,
      });
      return { saved: true, item };
    },
  }),
  // --- LOCATIONS ---
];
