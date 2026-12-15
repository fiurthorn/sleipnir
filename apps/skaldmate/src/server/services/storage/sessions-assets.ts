/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureDir } from "@std/fs";
import { dirname, join } from "@std/path";
import { parse as parseYaml } from "@std/yaml";
import { type Location, type SessionCharacter, sessionSchema, type StorySession } from "../types.ts";
import { deleteFileIfExists, getDirs, sanitizeId, writeYamlEntity } from "./base.ts";
import { initSkaldStorage } from "./entities.ts";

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
