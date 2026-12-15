/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureDir } from "@std/fs";
import { dirname, join, resolve } from "@std/path";
import { parse as parseYaml, stringify as stringifyYaml } from "@std/yaml";
import { appendGalleryEntry, type ImageArchiveEntry, type ImageArchiveKind } from "../types.ts";

function resolveDataDir(): string {
  const configured = Deno.env.get("SKALDMATE_DATA_DIR");
  if (configured) return resolve(configured);
  return resolve(new URL("../../../../data", import.meta.url).pathname);
}

export function getDirs() {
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

export function sanitizeId(raw: string): string {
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

export interface SchemaParser<T> {
  safeParse: (data: unknown) => { success: true; data: T } | { success: false };
}

export async function listYamlEntities<T>(dir: string, schema: SchemaParser<T>): Promise<T[]> {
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

export async function readYamlEntity<T extends { name?: string; title?: string }>(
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

export function stripUndefined(value: unknown): unknown {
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

export async function writeYamlEntity<T extends { id: string }>(dir: string, entity: T): Promise<T> {
  const safe = sanitizeId(entity.id);
  if (!safe) throw new Error("Ungültige ID");
  const clean = stripUndefined(entity);
  await Deno.writeTextFile(join(dir, `${safe}.yaml`), stringifyYaml(clean));
  return entity;
}

export async function deleteFileIfExists(path: string): Promise<boolean> {
  try {
    await Deno.remove(path);
    return true;
  } catch {
    return false;
  }
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;

export type AssetEntityClass = "characters" | "personas" | "locations";

export interface AssetReconcilable {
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
export async function reconcileEntityAssets<T extends AssetReconcilable>(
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
