/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import {
  type Character,
  characterSchema,
  type GameMaster,
  gameMasterSchema,
  type Location,
  locationSchema,
  type Persona,
  personaSchema,
  type SceneTemplate,
  sceneTemplateSchema,
} from "../types.ts";
import {
  deleteFileIfExists,
  getDirs,
  listYamlEntities,
  readYamlEntity,
  reconcileEntityAssets,
  sanitizeId,
  slugifyName,
  writeYamlEntity,
} from "./base.ts";
import { listSessions } from "./sessions-assets.ts";

let initializedDir: string | null = null;

async function seedDefaultsIfEmpty(): Promise<void> {
  const now = new Date().toISOString();
  const { gamemastersDir, locationsDir } = getDirs();

  // Default neutral Game Master
  const existingGms = await listYamlEntities(gamemastersDir, gameMasterSchema);
  if (existingGms.length === 0) {
    await saveGameMaster({
      id: "chronist",
      name: "Der Chronist",
      style: "neutral",
      systemPrompt:
        "Du bist ein neutraler, aufmerksamer Spielleiter. Halte die Welt konsistent, beschreibe Konsequenzen und Umgebungsdetails knapp und stimmungsvoll und entscheide fair, welche anwesenden Charaktere reagieren.",
      updatedAt: now,
    });
  }

  // Default simple Locations
  const existingLocations = await listYamlEntities(locationsDir, locationSchema);
  if (existingLocations.length === 0) {
    const defaults: Array<Parameters<typeof saveLocation>[0]> = [
      {
        id: "wohnung",
        name: "Die Wohnung",
        description: "Eine gemütliche Altbauwohnung mit warmem Lampenlicht, Bücherregalen und Blick auf die Straße.",
        atmosphere: "Vertraut, ruhig, leicht gedämpfte Geräusche von draußen.",
        details: "Wohnzimmer mit Sofa, Küchentresen, Flurtür, halb offenes Fenster.",
        updatedAt: now,
      },
      {
        id: "stadt",
        name: "Die Stadt",
        description: "Belebte Straßen bei Einbruch der Dämmerung, kleine Cafés, Neonlichter und nasse Gehwege.",
        atmosphere: "Lebendig, urban, Stimmengewirr und entfernter Verkehr.",
        details: "Eckcafé, U-Bahn-Eingang, beleuchtete Schaufenster, schmale Seitenstraße.",
        updatedAt: now,
      },
      {
        id: "wald",
        name: "Der Wald",
        description: "Ein alter Mischwald mit moosbewachsenen Steinen, schmalen Trampelpfaden und hohem Blätterdach.",
        atmosphere: "Still, geheimnisvoll, Rascheln im Unterholz, kühle Waldluft.",
        details: "Kleine Lichtung, knorrige Eiche, schmaler Bachlauf.",
        updatedAt: now,
      },
    ];
    for (const loc of defaults) {
      await saveLocation(loc);
    }
  }
}

export async function initSkaldStorage(): Promise<void> {
  const dirs = getDirs();
  if (initializedDir === dirs.dataDir) return;
  await ensureDir(dirs.personasDir);
  await ensureDir(dirs.charactersDir);
  await ensureDir(dirs.locationsDir);
  await ensureDir(dirs.gamemastersDir);
  await ensureDir(dirs.scenesDir);
  await ensureDir(dirs.sessionsDir);
  await ensureDir(dirs.assetsDir);
  initializedDir = dirs.dataDir;
  await seedDefaultsIfEmpty();
}

export interface SchemaParser<T> {
  safeParse: (data: unknown) => { success: true; data: T } | { success: false };
}

export async function listPersonas(): Promise<Persona[]> {
  await initSkaldStorage();
  const dir = getDirs().personasDir;
  const rawList = await listYamlEntities(dir, personaSchema);
  const list = await Promise.all(rawList.map((p) => reconcileEntityAssets("personas", dir, p)));
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getPersona(id: string): Promise<Persona | null> {
  await initSkaldStorage();
  const dir = getDirs().personasDir;
  const item = await readYamlEntity(dir, id, personaSchema);
  return item ? reconcileEntityAssets("personas", dir, item) : null;
}

export async function savePersona(
  input: Omit<Persona, "updatedAt" | "isDefault" | "voiceGender"> & {
    isDefault?: boolean;
    voiceGender?: Persona["voiceGender"];
    updatedAt?: string;
  },
): Promise<Persona> {
  await initSkaldStorage();
  const { personasDir } = getDirs();
  const id = sanitizeId(input.id) || slugifyName(input.name, "persona");
  const data = personaSchema.parse({
    ...input,
    id,
    isDefault: Boolean(input.isDefault),
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  });
  if (data.isDefault) {
    const existing = await listPersonas();
    for (const other of existing) {
      if (other.id !== data.id && other.isDefault) {
        await writeYamlEntity(personasDir, { ...other, isDefault: false });
      }
    }
  }
  return writeYamlEntity(personasDir, data);
}

export class EntityInUseError extends Error {
  constructor(
    public readonly entityKind: "persona" | "character" | "location" | "gamemaster",
    public readonly entityId: string,
    public readonly references: string[],
  ) {
    super(`Kann nicht gelöscht werden — noch verknüpft mit: ${references.join(", ")}.`);
    this.name = "EntityInUseError";
  }
}

async function assertEntityUnused(
  kind: "persona" | "character" | "location" | "gamemaster",
  id: string,
): Promise<void> {
  const safe = sanitizeId(id);
  if (!safe) return;

  const [sessions, locations] = await Promise.all([
    listSessions(),
    kind === "character" || kind === "location" ? listLocations() : Promise.resolve([]),
  ]);

  const refs: string[] = [];

  for (const s of sessions) {
    if (
      (kind === "persona" && s.personaId === safe) ||
      (kind === "character" && s.characterIds.includes(safe)) ||
      (kind === "location" && s.locationId === safe) ||
      (kind === "gamemaster" && s.gameMasterId === safe)
    ) {
      refs.push(`Szene "${s.title}"`);
    }
  }

  for (const loc of locations) {
    if (kind === "character" && loc.residentIds.includes(safe)) {
      refs.push(`Ort "${loc.name}" (Bewohner)`);
    }
    if (kind === "location" && loc.parentId === safe) {
      refs.push(`Unter-Ort "${loc.name}"`);
    }
  }

  if (refs.length > 0) {
    throw new EntityInUseError(kind, safe, refs);
  }
}

export async function deletePersona(id: string): Promise<boolean> {
  await initSkaldStorage();
  const safe = sanitizeId(id);
  if (!safe) return false;
  await assertEntityUnused("persona", safe);
  return deleteFileIfExists(join(getDirs().personasDir, `${safe}.yaml`));
}

// Characters (NPCs)
export async function listCharacters(): Promise<Character[]> {
  await initSkaldStorage();
  const dir = getDirs().charactersDir;
  const rawList = await listYamlEntities(dir, characterSchema);
  const list = await Promise.all(rawList.map((c) => reconcileEntityAssets("characters", dir, c)));
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getCharacter(id: string): Promise<Character | null> {
  await initSkaldStorage();
  const dir = getDirs().charactersDir;
  const item = await readYamlEntity(dir, id, characterSchema);
  return item ? reconcileEntityAssets("characters", dir, item) : null;
}

export async function saveCharacter(
  input:
    & Omit<
      Character,
      "updatedAt" | "clan" | "tags" | "inventory" | "greeting" | "exampleDialogue" | "relationships" | "portraitPrompt" | "voiceGender"
    >
    & {
      clan?: string;
      tags?: string[];
      inventory?: string[];
      greeting?: string;
      exampleDialogue?: string;
      relationships?: string;
      portraitPrompt?: string;
      voiceGender?: Character["voiceGender"];
      updatedAt?: string;
    },
): Promise<Character> {
  await initSkaldStorage();
  const normalizedTags = Array.isArray(input.tags) ? Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean))) : [];
  const data = characterSchema.parse({
    ...input,
    tags: normalizedTags,
    id: sanitizeId(input.id) || slugifyName(input.name, "char"),
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  });
  return writeYamlEntity(getDirs().charactersDir, data);
}

export async function deleteCharacter(id: string): Promise<boolean> {
  await initSkaldStorage();
  const safe = sanitizeId(id);
  if (!safe) return false;
  await assertEntityUnused("character", safe);
  return deleteFileIfExists(join(getDirs().charactersDir, `${safe}.yaml`));
}

// Locations
export async function listLocations(): Promise<Location[]> {
  await initSkaldStorage();
  const dir = getDirs().locationsDir;
  const rawList = await listYamlEntities(dir, locationSchema);
  const list = await Promise.all(rawList.map((l) => reconcileEntityAssets("locations", dir, l)));
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getLocation(id: string): Promise<Location | null> {
  await initSkaldStorage();
  const dir = getDirs().locationsDir;
  const item = await readYamlEntity(dir, id, locationSchema);
  return item ? reconcileEntityAssets("locations", dir, item) : null;
}

export async function saveLocation(
  input:
    & Omit<
      Location,
      "updatedAt" | "openingMessage" | "defaultSceneState" | "imagePrompt" | "mapPrompt" | "residentIds" | "connectedLocationIds"
    >
    & {
      residentIds?: string[];
      connectedLocationIds?: string[];
      openingMessage?: string;
      defaultSceneState?: string;
      imagePrompt?: string;
      mapPrompt?: string;
      updatedAt?: string;
    },
): Promise<Location> {
  await initSkaldStorage();
  const id = sanitizeId(input.id) || slugifyName(input.name, "loc");
  const parentId = input.parentId ? sanitizeId(input.parentId) : undefined;
  const data = locationSchema.parse({
    ...input,
    id,
    parentId: parentId && parentId !== id ? parentId : undefined,
    residentIds: Array.isArray(input.residentIds) ? input.residentIds : [],
    connectedLocationIds: Array.isArray(input.connectedLocationIds)
      ? Array.from(new Set(input.connectedLocationIds.filter((cid) => cid && cid !== id)))
      : [],
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  });
  return writeYamlEntity(getDirs().locationsDir, data);
}

export async function deleteLocation(id: string): Promise<boolean> {
  await initSkaldStorage();
  const safe = sanitizeId(id);
  if (!safe) return false;
  await assertEntityUnused("location", safe);
  return deleteFileIfExists(join(getDirs().locationsDir, `${safe}.yaml`));
}

// GameMasters
export async function listGameMasters(): Promise<GameMaster[]> {
  await initSkaldStorage();
  const list = await listYamlEntities(getDirs().gamemastersDir, gameMasterSchema);
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getGameMaster(id: string): Promise<GameMaster | null> {
  await initSkaldStorage();
  return readYamlEntity(getDirs().gamemastersDir, id, gameMasterSchema);
}

export async function saveGameMaster(
  input: Omit<GameMaster, "updatedAt" | "narrationFrequency" | "voiceGender" | "allowExtras" | "allowLocations"> & {
    narrationFrequency?: GameMaster["narrationFrequency"];
    voiceGender?: GameMaster["voiceGender"];
    allowExtras?: boolean;
    allowLocations?: boolean;
    updatedAt?: string;
  },
): Promise<GameMaster> {
  await initSkaldStorage();
  const data = gameMasterSchema.parse({
    ...input,
    id: sanitizeId(input.id) || slugifyName(input.name, "gm"),
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  });
  return writeYamlEntity(getDirs().gamemastersDir, data);
}

export async function deleteGameMaster(id: string): Promise<boolean> {
  await initSkaldStorage();
  const safe = sanitizeId(id);
  if (!safe) return false;
  await assertEntityUnused("gamemaster", safe);
  return deleteFileIfExists(join(getDirs().gamemastersDir, `${safe}.yaml`));
}

// Scene Templates
export async function listScenes(): Promise<SceneTemplate[]> {
  await initSkaldStorage();
  const list = await listYamlEntities(getDirs().scenesDir, sceneTemplateSchema);
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getScene(id: string): Promise<SceneTemplate | null> {
  await initSkaldStorage();
  return readYamlEntity(getDirs().scenesDir, id, sceneTemplateSchema);
}

export async function saveScene(
  input: Omit<SceneTemplate, "updatedAt" | "inventory"> & { inventory?: string[]; updatedAt?: string },
): Promise<SceneTemplate> {
  await initSkaldStorage();
  const id = sanitizeId(input.id) || slugifyName(input.title, "scene");
  const data = sceneTemplateSchema.parse({
    ...input,
    id,
    characterIds: Array.isArray(input.characterIds) ? input.characterIds : [],
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  });
  return writeYamlEntity(getDirs().scenesDir, data);
}

export async function deleteScene(id: string): Promise<boolean> {
  await initSkaldStorage();
  const safe = sanitizeId(id);
  if (!safe) return false;
  return deleteFileIfExists(join(getDirs().scenesDir, `${safe}.yaml`));
}

// Sessions (stored as YAML, with legacy .json read compatibility)
