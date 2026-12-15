/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureDir } from "@std/fs";
import { dirname, join, resolve } from "@std/path";
import { parse as parseYaml, stringify as stringifyYaml } from "@std/yaml";
import {
  appendGalleryEntry,
  type Character,
  characterSchema,
  type GameMaster,
  gameMasterSchema,
  type ImageArchiveEntry,
  type ImageArchiveKind,
  type Location,
  locationSchema,
  type Persona,
  personaSchema,
  type SceneTemplate,
  sceneTemplateSchema,
  type SessionCharacter,
  sessionSchema,
  type StorySession,
} from "./types.ts";

function resolveDataDir(): string {
  const configured = Deno.env.get("SKALDMATE_DATA_DIR");
  if (configured) return resolve(configured);
  return resolve(new URL("../../../data", import.meta.url).pathname);
}

function getDirs() {
  const dataDir = resolveDataDir();
  return {
    dataDir,
    personasDir: join(dataDir, "personas"),
    charactersDir: join(dataDir, "characters"),
    locationsDir: join(dataDir, "locations"),
    gamemastersDir: join(dataDir, "gamemasters"),
    scenesDir: join(dataDir, "scenes"),
    sessionsDir: join(dataDir, "sessions"),
    assetsDir: join(dataDir, "assets"),
  };
}

let initializedDir: string | null = null;

function sanitizeId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

export function slugifyName(name: string, fallbackPrefix = "item"): string {
  const slug = sanitizeId(
    name
      .replace(/ä/gi, "ae")
      .replace(/ö/gi, "oe")
      .replace(/ü/gi, "ue")
      .replace(/ß/g, "ss")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, ""),
  );
  return slug || `${fallbackPrefix}-${crypto.randomUUID().slice(0, 6)}`;
}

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

interface SchemaParser<T> {
  safeParse: (data: unknown) => { success: true; data: T } | { success: false };
}

async function listYamlEntities<T>(dir: string, schema: SchemaParser<T>): Promise<T[]> {
  const items: T[] = [];
  try {
    for await (const entry of Deno.readDir(dir)) {
      if (!entry.isFile || !entry.name.endsWith(".yaml")) continue;
      try {
        const raw = await Deno.readTextFile(join(dir, entry.name));
        const parsed = parseYaml(raw);
        const validated = schema.safeParse(parsed);
        if (validated.success) {
          items.push(validated.data);
        }
      } catch {
        // Skip invalid files
      }
    }
  } catch {
    // Directory may not exist yet
  }
  return items;
}

async function readYamlEntity<T extends { name?: string; title?: string }>(
  dir: string,
  idOrName: string,
  schema: SchemaParser<T>,
): Promise<T | null> {
  const safe = sanitizeId(idOrName);
  if (safe) {
    try {
      const raw = await Deno.readTextFile(join(dir, `${safe}.yaml`));
      const parsed = parseYaml(raw);
      const validated = schema.safeParse(parsed);
      if (validated.success) return validated.data;
    } catch {
      // Fallback: 1:1 Name-/Titel-Match
    }
  }

  const needle = idOrName.trim().toLowerCase();
  if (!needle) return null;
  const all = await listYamlEntities(dir, schema);
  return all.find(
    (item) =>
      item.name?.trim().toLowerCase() === needle ||
      item.title?.trim().toLowerCase() === needle,
  ) ?? null;
}

function stripUndefined(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.filter((v) => v !== undefined).map(stripUndefined);
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out;
  }
  return value;
}

async function writeYamlEntity<T extends { id: string }>(dir: string, entity: T): Promise<T> {
  const safe = sanitizeId(entity.id);
  if (!safe) throw new Error("Ungültige ID");
  const clean = stripUndefined(entity);
  await Deno.writeTextFile(join(dir, `${safe}.yaml`), stringifyYaml(clean));
  return entity;
}

async function deleteFileIfExists(path: string): Promise<boolean> {
  try {
    await Deno.remove(path);
    return true;
  } catch {
    return false;
  }
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;

type AssetEntityClass = "characters" | "personas" | "locations";

interface AssetReconcilable {
  id: string;
  portraitFile?: string;
  imageFile?: string;
  mapFile?: string;
  gallery?: ImageArchiveEntry[];
}

function inferImageKind(className: AssetEntityClass, fileName: string): ImageArchiveKind {
  if (className !== "locations") return "portrait";
  return /(?:^|[_-])map(?:[_.-]|$)|^locmap_/i.test(fileName) ? "map" : "image";
}

async function migrateFlatAssetRef(
  assetsDir: string,
  className: AssetEntityClass,
  id: string,
  ref: string,
): Promise<string> {
  if (!ref || ref.includes("/")) return ref;
  const targetRel = `${className}/${id}/${ref}`;
  const srcPath = join(assetsDir, ref);
  const dstPath = join(assetsDir, targetRel);
  try {
    await Deno.stat(dstPath);
    return targetRel;
  } catch {
    // Not yet at targetRel; try copying from flat root
  }
  try {
    await Deno.stat(srcPath);
    await ensureDir(dirname(dstPath));
    await Deno.copyFile(srcPath, dstPath);
    return targetRel;
  } catch {
    return ref;
  }
}

/**
 * Normalizes flat asset references to <class>/<id>/<name> and registers
 * any unindexed image files found inside data/assets/<class>/<id>/ into gallery.
 */
async function reconcileEntityAssets<T extends AssetReconcilable>(
  className: AssetEntityClass,
  yamlDir: string,
  entity: T,
): Promise<T> {
  const { assetsDir } = getDirs();
  const next: T = { ...entity, gallery: entity.gallery ? [...entity.gallery] : undefined };
  let changed = false;

  const refFields = className === "locations" ? (["imageFile", "mapFile"] as const) : (["portraitFile"] as const);
  for (const field of refFields) {
    const val = next[field];
    if (typeof val === "string" && val) {
      const migrated = await migrateFlatAssetRef(assetsDir, className, entity.id, val);
      if (migrated !== val) {
        (next as Record<string, unknown>)[field] = migrated;
        changed = true;
      }
    }
  }

  if (Array.isArray(next.gallery)) {
    const updatedGallery: ImageArchiveEntry[] = [];
    for (const item of next.gallery) {
      const migrated = await migrateFlatAssetRef(assetsDir, className, entity.id, item.fileName);
      if (migrated !== item.fileName) changed = true;
      updatedGallery.push(migrated !== item.fileName ? { ...item, fileName: migrated } : item);
    }
    next.gallery = updatedGallery;
  }

  const entityAssetsDir = join(assetsDir, className, entity.id);
  const diskFiles: string[] = [];
  try {
    for await (const entry of Deno.readDir(entityAssetsDir)) {
      if (entry.isFile && IMAGE_EXT_RE.test(entry.name)) {
        diskFiles.push(entry.name);
      }
    }
  } catch {
    // No entity asset directory yet
  }

  if (diskFiles.length > 0) {
    diskFiles.sort();
    let gallery = next.gallery ?? [];
    for (const file of diskFiles) {
      const rel = `${className}/${entity.id}/${file}`;
      const kind = inferImageKind(className, file);
      if (!gallery.some((item) => item.fileName === rel)) {
        gallery = appendGalleryEntry(gallery, { fileName: rel, kind });
        changed = true;
      }
      if (className === "locations") {
        if (kind === "map" && !next.mapFile) {
          next.mapFile = rel;
          changed = true;
        } else if (kind === "image" && !next.imageFile) {
          next.imageFile = rel;
          changed = true;
        }
      } else if (!next.portraitFile) {
        next.portraitFile = rel;
        changed = true;
      }
    }
    if (gallery.length > 0) {
      next.gallery = gallery;
    }
  }

  if (changed) {
    await writeYamlEntity(yamlDir, next);
  }
  return next;
}

// Personas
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
function parseSessionContent(fileName: string, raw: string): StorySession | null {
  try {
    const parsedRaw = fileName.endsWith(".yaml") ? parseYaml(raw) : JSON.parse(raw);
    const parsed = sessionSchema.safeParse(parsedRaw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function listSessions(): Promise<StorySession[]> {
  await initSkaldStorage();
  const { sessionsDir } = getDirs();
  const byId = new Map<string, StorySession>();
  try {
    for await (const entry of Deno.readDir(sessionsDir)) {
      if (!entry.isFile || (!entry.name.endsWith(".yaml") && !entry.name.endsWith(".json"))) continue;
      try {
        const raw = await Deno.readTextFile(join(sessionsDir, entry.name));
        const session = parseSessionContent(entry.name, raw);
        if (!session) continue;
        // Prefer .yaml over legacy .json if both exist
        if (entry.name.endsWith(".yaml") || !byId.has(session.id)) {
          byId.set(session.id, session);
        }
      } catch {
        // Ignore broken session file
      }
    }
  } catch {
    // Ignore
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getSession(idOrTitle: string): Promise<StorySession | null> {
  await initSkaldStorage();
  const safe = sanitizeId(idOrTitle);
  const { sessionsDir } = getDirs();
  if (safe) {
    for (const ext of ["yaml", "json"] as const) {
      try {
        const raw = await Deno.readTextFile(join(sessionsDir, `${safe}.${ext}`));
        const session = parseSessionContent(`${safe}.${ext}`, raw);
        if (session) return session;
      } catch {
        // Try next extension
      }
    }
  }

  const needle = idOrTitle.trim().toLowerCase();
  if (!needle) return null;
  const all = await listSessions();
  return all.find((s) => s.title.trim().toLowerCase() === needle) ?? null;
}

export async function saveSession(
  session:
    & Omit<
      StorySession,
      | "compressedSummary"
      | "compressedUntilIndex"
      | "resolvedContext"
      | "inventory"
      | "variables"
      | "gmNotes"
      | "sessionCharacters"
      | "sessionLocations"
    >
    & {
      sessionCharacters?: SessionCharacter[];
      sessionLocations?: Location[];
      inventory?: string[];
      variables?: Record<string, string>;
      gmNotes?: string;
      resolvedContext?: string;
      compressedSummary?: string;
      compressedUntilIndex?: number;
    },
): Promise<StorySession> {
  await initSkaldStorage();
  const safe = sanitizeId(session.id) || crypto.randomUUID();
  const validated = sessionSchema.parse({
    ...session,
    id: safe,
    updatedAt: new Date().toISOString(),
  });
  await writeYamlEntity(getDirs().sessionsDir, validated);
  return validated;
}

export async function deleteSession(id: string): Promise<boolean> {
  await initSkaldStorage();
  const safe = sanitizeId(id);
  if (!safe) return false;
  const { sessionsDir } = getDirs();
  const deletedYaml = await deleteFileIfExists(join(sessionsDir, `${safe}.yaml`));
  const deletedJson = await deleteFileIfExists(join(sessionsDir, `${safe}.json`));
  return deletedYaml || deletedJson;
}

// Assets (generated portraits & scene images under <class>/<id>/<name>)
function sanitizeAssetRelPath(relPath: string): string {
  const parts = relPath
    .replace(/\\/g, "/")
    .split("/")
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..")
    .map((seg) => seg.replace(/[^a-zA-Z0-9._-]/g, "_"));
  return parts.join("/");
}

async function collectAssetFilesRecursive(dir: string, prefix: string, out: string[]): Promise<void> {
  for await (const entry of Deno.readDir(dir)) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = join(dir, entry.name);
    if (entry.isDirectory) {
      await collectAssetFilesRecursive(full, rel, out);
    } else if (entry.isFile) {
      out.push(rel);
    }
  }
}

export async function saveAssetBytes(fileName: string, bytes: Uint8Array): Promise<string> {
  await initSkaldStorage();
  const safePath = sanitizeAssetRelPath(fileName);
  if (!safePath) throw new Error("Ungültiger Asset-Pfad");
  const fullPath = join(getDirs().assetsDir, safePath);
  await ensureDir(dirname(fullPath));
  await Deno.writeFile(fullPath, bytes);
  return safePath;
}

export async function readAssetBytes(fileName: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  await initSkaldStorage();
  const safePath = sanitizeAssetRelPath(fileName);
  if (!safePath) return null;
  try {
    const bytes = await Deno.readFile(join(getDirs().assetsDir, safePath));
    const lower = safePath.toLowerCase();
    const contentType = lower.endsWith(".jpg") || lower.endsWith(".jpeg") ? "image/jpeg" : lower.endsWith(".webp") ? "image/webp" : "image/png";
    return { bytes, contentType };
  } catch {
    return null;
  }
}

export async function listAssetFiles(): Promise<string[]> {
  await initSkaldStorage();
  const files: string[] = [];
  await collectAssetFilesRecursive(getDirs().assetsDir, "", files);
  return files.sort();
}

export async function deleteAssetFile(fileName: string): Promise<boolean> {
  await initSkaldStorage();
  const safePath = sanitizeAssetRelPath(fileName);
  if (!safePath) return false;
  return await deleteFileIfExists(join(getDirs().assetsDir, safePath));
}
