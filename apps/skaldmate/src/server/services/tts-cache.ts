/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { dirname, join } from "@std/path";

const MAX_TTS_DISK_CACHE_BYTES = 1024 * 1024 * 1024; // 1 GiB

function getBaseDataDir(): string {
  const configured = Deno.env.get("SKALDMATE_DATA_DIR")?.trim();
  return configured || join(Deno.cwd(), "data");
}

export function getTtsCacheDir(): string {
  return join(getBaseDataDir(), ".tts-cache");
}

export function getAudioExportsDir(): string {
  return join(getBaseDataDir(), "exports");
}

export async function computeTtsCacheHash(voice: string, text: string): Promise<string> {
  const input = new TextEncoder().encode(`${voice}|${text}`);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function isValidWavBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 44) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) {
    return false;
  }
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = view.getUint32(offset, false);
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;
    if (chunkId === 0x64617461) {
      return chunkSize > 0 && bodyStart < bytes.length;
    }
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }
  return false;
}

/**
 * Writes bytes atomically via a unique temporary file in the same directory
 * followed by a POSIX atomic rename so readers never observe partial files.
 */
export async function writeFileAtomic(targetPath: string, bytes: Uint8Array): Promise<void> {
  const dir = dirname(targetPath);
  await Deno.mkdir(dir, { recursive: true });
  const tmpPath = `${targetPath}.tmp-${crypto.randomUUID()}`;
  try {
    await Deno.writeFile(tmpPath, bytes, { createNew: true });
    await Deno.rename(tmpPath, targetPath);
  } catch (err) {
    await Deno.remove(tmpPath).catch(() => {});
    throw err;
  }
}

export async function readTtsDiskCache(hash: string): Promise<Uint8Array | null> {
  const filePath = join(getTtsCacheDir(), `${hash}.wav`);
  try {
    const bytes = await Deno.readFile(filePath);
    if (!isValidWavBytes(bytes)) {
      await Deno.remove(filePath).catch(() => {});
      return null;
    }
    return bytes;
  } catch {
    return null;
  }
}

async function pruneTtsDiskCacheIfNeeded(maxBytes = MAX_TTS_DISK_CACHE_BYTES): Promise<void> {
  const dir = getTtsCacheDir();
  const entries: { path: string; size: number; mtimeMs: number }[] = [];
  let totalBytes = 0;

  try {
    for await (const entry of Deno.readDir(dir)) {
      if (!entry.isFile || !entry.name.endsWith(".wav")) continue;
      const fullPath = join(dir, entry.name);
      const stat = await Deno.stat(fullPath).catch(() => null);
      if (!stat) continue;
      totalBytes += stat.size;
      entries.push({ path: fullPath, size: stat.size, mtimeMs: stat.mtime?.getTime() ?? 0 });
    }
  } catch {
    return;
  }

  if (totalBytes <= maxBytes) return;
  entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
  for (const item of entries) {
    if (totalBytes <= maxBytes) break;
    await Deno.remove(item.path).catch(() => {});
    totalBytes -= item.size;
  }
}

export async function writeTtsDiskCache(hash: string, bytes: Uint8Array): Promise<void> {
  if (!isValidWavBytes(bytes)) return;
  const filePath = join(getTtsCacheDir(), `${hash}.wav`);
  await writeFileAtomic(filePath, bytes);
  await pruneTtsDiskCacheIfNeeded();
}

export interface SessionAudioExportMeta {
  sessionId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  updatedAt: string;
}

function sanitizeExportId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export async function saveSessionAudioExport(
  sessionId: string,
  fileName: string,
  contentType: string,
  bytes: Uint8Array,
): Promise<SessionAudioExportMeta> {
  const safeId = sanitizeExportId(sessionId);
  const ext = contentType === "audio/mpeg" ? "mp3" : "wav";
  const dir = getAudioExportsDir();
  const audioPath = join(dir, `${safeId}.${ext}`);
  const metaPath = join(dir, `${safeId}.meta.json`);
  const meta: SessionAudioExportMeta = {
    sessionId,
    fileName,
    contentType,
    sizeBytes: bytes.length,
    updatedAt: new Date().toISOString(),
  };

  await writeFileAtomic(audioPath, bytes);
  await writeFileAtomic(metaPath, new TextEncoder().encode(JSON.stringify(meta, null, 2)));
  return meta;
}

export async function readSessionAudioExportMeta(sessionId: string): Promise<SessionAudioExportMeta | null> {
  const safeId = sanitizeExportId(sessionId);
  const metaPath = join(getAudioExportsDir(), `${safeId}.meta.json`);
  try {
    const raw = await Deno.readTextFile(metaPath);
    const parsed = JSON.parse(raw) as SessionAudioExportMeta;
    const ext = parsed.contentType === "audio/mpeg" ? "mp3" : "wav";
    const audioPath = join(getAudioExportsDir(), `${safeId}.${ext}`);
    const stat = await Deno.stat(audioPath).catch(() => null);
    if (!stat || stat.size === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function readSessionAudioExportFile(
  sessionId: string,
): Promise<{ meta: SessionAudioExportMeta; bytes: Uint8Array } | null> {
  const meta = await readSessionAudioExportMeta(sessionId);
  if (!meta) return null;
  const safeId = sanitizeExportId(sessionId);
  const ext = meta.contentType === "audio/mpeg" ? "mp3" : "wav";
  const audioPath = join(getAudioExportsDir(), `${safeId}.${ext}`);
  try {
    const bytes = await Deno.readFile(audioPath);
    if (bytes.length === 0) return null;
    return { meta, bytes };
  } catch {
    return null;
  }
}
