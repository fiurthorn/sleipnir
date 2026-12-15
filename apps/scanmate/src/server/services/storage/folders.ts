/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureDir } from "@std/fs";
import { dirname, join, relative } from "@std/path";
import { parse as parseYaml } from "@std/yaml";
import { type DocumentMetadata, documentMetadataSchema } from "../types.ts";
import { DOCUMENTS_DIR, initStorage, replaceRelPathPrefix, resolveDocPathSafe, sanitizeSubpath, serializeMetadataYaml } from "./paths.ts";

/**
 * Listet alle Ordner/Pfade unterhalb von DOCUMENTS_DIR auf (für Ordnerauswahl im UI).
 */
export async function listFolderPaths(): Promise<string[]> {
  await initStorage();
  const folders: string[] = [""]; // Root immer vorhanden

  async function walk(dir: string) {
    try {
      for await (const entry of Deno.readDir(dir)) {
        if (entry.isDirectory && !entry.name.startsWith(".")) {
          const full = join(dir, entry.name);
          const rel = relative(DOCUMENTS_DIR, full).replace(/\\/g, "/");
          folders.push(rel);
          await walk(full);
        }
      }
    } catch {
      // ignore
    }
  }

  await walk(DOCUMENTS_DIR);
  return folders.sort();
}

/**
 * Erstellt einen neuen Unterordner im Ablageverzeichnis.
 */
export async function createFolder(subpath: string): Promise<string> {
  const safe = sanitizeSubpath(subpath);
  if (!safe) return "";
  const full = join(DOCUMENTS_DIR, safe);
  await ensureDir(full);
  return safe;
}

async function moveDirContentsMerge(srcDir: string, destDir: string): Promise<void> {
  await ensureDir(destDir);
  for await (const entry of Deno.readDir(srcDir)) {
    const srcPath = join(srcDir, entry.name);
    const destPath = join(destDir, entry.name);
    if (entry.isDirectory) {
      await moveDirContentsMerge(srcPath, destPath);
      await Deno.remove(srcPath);
    } else {
      await Deno.rename(srcPath, destPath);
    }
  }
}

async function updateSidecarsAfterFolderRename(dir: string, oldPrefix: string, newPrefix: string): Promise<number> {
  let updatedCount = 0;
  for await (const entry of Deno.readDir(dir)) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory && !entry.name.startsWith(".")) {
      updatedCount += await updateSidecarsAfterFolderRename(fullPath, oldPrefix, newPrefix);
      continue;
    }
    if (!entry.isFile) continue;

    const isYaml = entry.name.endsWith(".yaml") || entry.name.endsWith(".yml");
    const isJson = entry.name.endsWith(".json");
    if (!isYaml && !isJson) continue;

    try {
      const content = await Deno.readTextFile(fullPath);
      const parsed = isYaml ? parseYaml(content) : JSON.parse(content);
      const validated = documentMetadataSchema.safeParse(parsed);
      if (!validated.success) continue;

      const doc = validated.data;
      const updatedDoc: DocumentMetadata = {
        ...doc,
        targetPath: doc.targetPath ? replaceRelPathPrefix(doc.targetPath, oldPrefix, newPrefix) : newPrefix,
        fileNamePdf: replaceRelPathPrefix(doc.fileNamePdf, oldPrefix, newPrefix),
        fileNameYaml: doc.fileNameYaml ? replaceRelPathPrefix(doc.fileNameYaml, oldPrefix, newPrefix) : undefined,
        fileNameJson: doc.fileNameJson ? replaceRelPathPrefix(doc.fileNameJson, oldPrefix, newPrefix) : undefined,
      };
      await Deno.writeTextFile(fullPath, serializeMetadataYaml(documentMetadataSchema.parse(updatedDoc)));
      updatedCount++;
    } catch {
      // defekte Sidecar-Datei überspringen
    }
  }
  return updatedCount;
}

/**
 * Benennt einen Archiv-Ordner um (oder führt ihn mit einem bestehenden Zielordner zusammen)
 * und aktualisiert alle betroffenen Dokument-Sidecars.
 */
export async function renameFolder(
  oldSubpath: string,
  newSubpath: string,
): Promise<{ path: string; updatedDocs: number }> {
  await initStorage();
  const oldSafe = sanitizeSubpath(oldSubpath);
  const newSafe = sanitizeSubpath(newSubpath);

  if (!oldSafe || !newSafe) {
    throw new Error("Ungültiger Ordnerpfad");
  }
  if (oldSafe === newSafe) {
    return { path: newSafe, updatedDocs: 0 };
  }
  if (newSafe.startsWith(`${oldSafe}/`)) {
    throw new Error("Zielordner darf nicht innerhalb des Quellordners liegen");
  }

  const oldFull = resolveDocPathSafe(oldSafe);
  const newFull = resolveDocPathSafe(newSafe);
  if (!oldFull || !newFull) {
    throw new Error("Ungültiger Ordnerpfad");
  }

  let oldStat: Deno.FileInfo;
  try {
    oldStat = await Deno.stat(oldFull);
  } catch {
    throw new Error("Quellordner existiert nicht");
  }
  if (!oldStat.isDirectory) {
    throw new Error("Quellpfad ist kein Ordner");
  }

  let targetExists = false;
  try {
    const destStat = await Deno.stat(newFull);
    if (!destStat.isDirectory) {
      throw new Error("Zielpfad existiert bereits und ist kein Ordner");
    }
    targetExists = true;
  } catch (err) {
    if (!(err instanceof Deno.errors.NotFound)) {
      throw err;
    }
  }

  if (targetExists) {
    await moveDirContentsMerge(oldFull, newFull);
    await Deno.remove(oldFull);
  } else {
    await ensureDir(dirname(newFull));
    await Deno.rename(oldFull, newFull);
  }

  const updatedDocs = await updateSidecarsAfterFolderRename(newFull, oldSafe, newSafe);
  return { path: newSafe, updatedDocs };
}
