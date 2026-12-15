/**
 * @project Sleipnir Stack / Skaldmate MCP
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MCP_ANNOTATIONS, mcpError, mcpJson, McpServer, z } from "@sleipnir/core/mcp";
import { tool, type ToolSet } from "ai";
import { VERSION } from "../../../../packages/sleipnir/src/version.g.ts";
import { cleanupOrphanedSkaldAssets, runSkaldConsistencyCheck } from "./services/consistency.ts";
import { saveDataUrlAsAsset } from "./services/image.ts";
import { resolveSkaldId } from "./services/lookup.ts";
import {
  deleteCharacter,
  deleteGameMaster,
  deleteLocation,
  deletePersona,
  deleteScene,
  deleteSession,
  getCharacter,
  getGameMaster,
  getLocation,
  getPersona,
  getScene,
  getSession,
  initSkaldStorage,
  listCharacters,
  listGameMasters,
  listLocations,
  listPersonas,
  listScenes,
  listSessions,
  saveCharacter,
  saveGameMaster,
  saveLocation,
  savePersona,
  saveScene,
  saveSession,
  slugifyName,
} from "./services/storage.ts";

/**
 * Resolves an existing entity by exact ID, slugified ID, or case-insensitive name/title
 * so LLM tool calls that omit `id` or pass a display name still update in place.
 */
async function findExistingByIdOrName<T extends { id: string }>(
  idOrName: string | undefined,
  fallbackName: string | undefined,
  prefix: string,
  getById: (id: string) => Promise<T | null>,
  listAll: () => Promise<T[]>,
  getLabel: (item: T) => string,
): Promise<T | null> {
  const candidates = [idOrName, fallbackName].map((s) => s?.trim()).filter((s): s is string => Boolean(s));
  if (candidates.length === 0) return null;

  if (idOrName?.trim()) {
    const direct = await getById(idOrName.trim());
    if (direct) return direct;
  }

  const all = await listAll();
  for (const cand of candidates) {
    const lower = cand.toLowerCase();
    const slug = slugifyName(cand, prefix);
    const match = all.find((item) => item.id === cand || item.id === slug || getLabel(item).trim().toLowerCase() === lower);
    if (match) return match;
  }
  return null;
}

function normalizeVoiceGender(val: string | null | undefined): "" | "female" | "male" | undefined {
  if (val === undefined || val === null) return undefined;
  const v = val.trim().toLowerCase();
  if (v === "female" || v === "f" || v === "weiblich" || v === "frau") return "female";
  if (v === "male" || v === "m" || v === "männlich" || v === "maennlich" || v === "mann") return "male";
  return "";
}

function normalizeStringList(val: string | string[] | undefined): string[] | undefined {
  if (val === undefined) return undefined;
  const parts = Array.isArray(val) ? val : val.split(",");
  return Array.from(new Set(parts.map((s) => String(s || "").trim()).filter(Boolean)));
}

type SkaldAnnotations = (typeof MCP_ANNOTATIONS)[keyof typeof MCP_ANNOTATIONS];

interface SkaldToolDef<TShape extends z.ZodRawShape = z.ZodRawShape> {
  name: string;
  description: string;
  shape: TShape;
  annotations: SkaldAnnotations;
  mutatesData?: boolean;
  execute: (args: z.infer<z.ZodObject<TShape>>) => Promise<unknown>;
}

function defineSkaldTool<TShape extends z.ZodRawShape>(def: SkaldToolDef<TShape>): SkaldToolDef<TShape> {
  return def;
}

const SKALD_TOOLS = [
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
