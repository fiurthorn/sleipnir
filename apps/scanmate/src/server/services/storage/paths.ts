/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { DocumentMetadata } from "../types.ts";
import { ensureDir } from "@std/fs";
import { dirname, join, normalize, resolve } from "@std/path";
import { stringify as stringifyYaml } from "@std/yaml";

export const DOCUMENTS_DIR = Deno.env.get("SCANMATE_DATA_DIR") ||
  new URL("../../../../data/documents", import.meta.url).pathname;

export const PENDING_DIR = join(DOCUMENTS_DIR, ".pending");

export function sanitizeFilename(str: string): string {
  return str
    .replace(/[^a-zA-Z0-9äöüÄÖÜß\-_ ]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 60);
}

export function sanitizeSubpath(subpath?: string): string {
  if (!subpath) return "";
  return subpath
    .replace(/\\/g, "/")
    .split("/")
    .map((seg) => sanitizeFilename(seg))
    .filter((seg) => seg && seg !== "." && seg !== "..")
    .join("/");
}

export async function initStorage(): Promise<void> {
  await ensureDir(DOCUMENTS_DIR);
}

export function replaceRelPathPrefix(relPath: string, oldPrefix: string, newPrefix: string): string {
  const normalized = relPath.replace(/\\/g, "/");
  if (normalized === oldPrefix) return newPrefix;
  if (normalized.startsWith(`${oldPrefix}/`)) {
    return `${newPrefix}${normalized.slice(oldPrefix.length)}`;
  }
  return normalized;
}

export function getSidecarRelPath(doc: DocumentMetadata): string {
  return doc.fileNameYaml || doc.fileNameJson || doc.fileNamePdf.replace(/\.pdf$/i, ".yaml");
}

export function serializeMetadataYaml(doc: DocumentMetadata): string {
  const clean = Object.fromEntries(
    Object.entries(doc).filter(([, value]) => value !== undefined),
  );
  return stringifyYaml(clean);
}

export function resolveDocPathSafe(relPath: string): string | null {
  if (!relPath || typeof relPath !== "string") return null;
  const clean = normalize(relPath.replace(/^(\/|\\)+/, ""));
  if (!clean || clean === "." || clean.startsWith("..")) return null;
  const full = resolve(DOCUMENTS_DIR, clean);
  const base = DOCUMENTS_DIR.endsWith("/") ? DOCUMENTS_DIR.slice(0, -1) : DOCUMENTS_DIR;
  if (full !== base && !full.startsWith(`${base}/`)) return null;
  return full;
}

export async function moveFileIfExists(oldRelPath: string, newRelPath: string): Promise<void> {
  if (oldRelPath === newRelPath) return;
  const oldFull = resolveDocPathSafe(oldRelPath);
  const newFull = resolveDocPathSafe(newRelPath);
  if (!oldFull || !newFull) return;
  try {
    await Deno.stat(oldFull);
  } catch {
    return;
  }
  await ensureDir(dirname(newFull));
  await Deno.rename(oldFull, newFull);
}

export function decodeBase64ToBytes(rawBase64: string): Uint8Array {
  const clean = rawBase64.replace(/^data:application\/pdf;base64,/, "").replace(/\s/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}
