/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureDir } from "@std/fs";
import { extname, join } from "@std/path";
import { convertOfficeToPdf, isOfficeExtension } from "./office.ts";
import { getPendingScan, listPendingScans, savePendingPdf, savePendingScan } from "./storage.ts";

const DEFAULT_INBOX_DIR = Deno.env.get("SCANMATE_INBOX_DIR") ||
  new URL("../../../data/inbox", import.meta.url).pathname;

const POLL_INTERVAL_MS = 10_000;
const DEBOUNCE_MS = 1_500;
const FRESH_FILE_AGE_MS = 2_000;
const STABILITY_WAIT_MS = 350;
const RECENT_HASH_TTL_MS = 10 * 60_000;

const IMAGE_MIME_TYPES: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const TEMP_EXTENSIONS = new Set([".tmp", ".part", ".crdownload", ".download"]);

let isProcessing = false;
let rerunRequested = false;
const recentContentHashes = new Map<string, number>();

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function pruneRecentHashes(now: number): void {
  for (const [hash, ts] of recentContentHashes) {
    if (now - ts > RECENT_HASH_TTL_MS) {
      recentContentHashes.delete(hash);
    }
  }
}

async function isDuplicatePendingContent(contentHash: string, base64: string): Promise<boolean> {
  const now = Date.now();
  pruneRecentHashes(now);
  if (recentContentHashes.has(contentHash)) return true;

  const existing = await listPendingScans();
  for (const item of existing) {
    const full = await getPendingScan(item.id);
    if (!full) continue;
    const existingPayload = full.pdfBase64 ?? full.pages[0] ?? "";
    const normalized = existingPayload.replace(/^data:[^;]+;base64,/, "");
    if (normalized === base64) {
      recentContentHashes.set(contentHash, now);
      return true;
    }
  }
  return false;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(chunks.join(""));
}

function isIgnorableFile(name: string): boolean {
  if (name.startsWith(".")) return true;
  const ext = extname(name).toLowerCase();
  if (TEMP_EXTENSIONS.has(ext)) return true;
  return ext !== ".pdf" && !(ext in IMAGE_MIME_TYPES) && !isOfficeExtension(ext);
}

function buildLabel(filename: string): string {
  const ext = extname(filename);
  const base = ext ? filename.slice(0, -ext.length) : filename;
  return base.trim() || filename;
}

async function isFileStable(filePath: string): Promise<boolean> {
  const initial = await Deno.stat(filePath);
  if (!initial.isFile || initial.size === 0) return false;

  const modifiedAt = initial.mtime?.getTime() ?? 0;
  if (Date.now() - modifiedAt >= FRESH_FILE_AGE_MS) return true;

  await new Promise((resolve) => setTimeout(resolve, STABILITY_WAIT_MS));
  const after = await Deno.stat(filePath);
  return after.size === initial.size && after.size > 0;
}

async function moveToErrorDir(inboxDir: string, filePath: string, filename: string, err: unknown): Promise<void> {
  const errorDir = join(inboxDir, ".error");
  await ensureDir(errorDir);
  const target = join(errorDir, `${Date.now()}_${filename}`);
  try {
    await Deno.rename(filePath, target);
  } catch (moveErr) {
    console.error(`[Inbox] Konnte fehlerhafte Datei '${filename}' nicht verschieben:`, moveErr);
  }
  console.error(`[Inbox] Fehler beim Import von '${filename}':`, err);
}

async function importSingleFile(inboxDir: string, filename: string): Promise<"imported" | "skipped" | "failed"> {
  const filePath = join(inboxDir, filename);

  let stable = false;
  try {
    stable = await isFileStable(filePath);
  } catch {
    return "skipped";
  }
  if (!stable) return "skipped";

  try {
    const bytes = await Deno.readFile(filePath);
    const ext = extname(filename).toLowerCase();
    const label = buildLabel(filename);
    const contentHash = await sha256Hex(bytes);

    if (isOfficeExtension(ext)) {
      if (recentContentHashes.has(contentHash)) {
        await Deno.remove(filePath);
        console.log(`[Inbox] Duplikat übersprungen: ${filename}`);
        return "skipped";
      }

      const pdfBytes = await convertOfficeToPdf(filePath);
      const pdfBase64 = bytesToBase64(pdfBytes);
      const pdfHash = await sha256Hex(pdfBytes);

      if (await isDuplicatePendingContent(pdfHash, pdfBase64)) {
        await Deno.remove(filePath);
        console.log(`[Inbox] Duplikat übersprungen: ${filename}`);
        return "skipped";
      }

      await savePendingPdf(pdfBase64, label);
      const now = Date.now();
      recentContentHashes.set(contentHash, now);
      recentContentHashes.set(pdfHash, now);
      await Deno.remove(filePath);
      return "imported";
    }

    const base64 = bytesToBase64(bytes);

    if (await isDuplicatePendingContent(contentHash, base64)) {
      await Deno.remove(filePath);
      console.log(`[Inbox] Duplikat übersprungen: ${filename}`);
      return "skipped";
    }

    if (ext === ".pdf") {
      await savePendingPdf(base64, label);
    } else {
      const mimeType = IMAGE_MIME_TYPES[ext];
      if (!mimeType) return "skipped";
      await savePendingScan([`data:${mimeType};base64,${base64}`], label);
    }

    recentContentHashes.set(contentHash, Date.now());
    await Deno.remove(filePath);
    return "imported";
  } catch (err) {
    await moveToErrorDir(inboxDir, filePath, filename, err);
    return "failed";
  }
}

/**
 * Scannt das Inbox-Verzeichnis einmalig und schiebt gefundene PDFs/Bilder in ScanMates .pending-Queue.
 */
export async function processInboxOnce(
  inboxDir: string = DEFAULT_INBOX_DIR,
): Promise<{ imported: number; failed: number }> {
  if (isProcessing) {
    rerunRequested = true;
    return { imported: 0, failed: 0 };
  }

  isProcessing = true;
  let totalImported = 0;
  let totalFailed = 0;

  try {
    await ensureDir(inboxDir);

    do {
      rerunRequested = false;
      const filenames: string[] = [];

      for await (const entry of Deno.readDir(inboxDir)) {
        if (!entry.isFile || isIgnorableFile(entry.name)) continue;
        filenames.push(entry.name);
      }

      filenames.sort((a, b) => a.localeCompare(b));

      for (const filename of filenames) {
        const result = await importSingleFile(inboxDir, filename);
        if (result === "imported") totalImported++;
        if (result === "failed") totalFailed++;
      }
    } while (rerunRequested);
  } finally {
    isProcessing = false;
  }

  if (totalImported > 0 || totalFailed > 0) {
    console.log(`[Inbox] ${totalImported} Datei(en) importiert, ${totalFailed} fehlgeschlagen (${inboxDir})`);
  }

  return { imported: totalImported, failed: totalFailed };
}

/**
 * Startet den automatischen Inbox-Watcher (Filesystem-Events + Fallback-Intervall).
 */
export function startInboxWatcher(inboxDir: string = DEFAULT_INBOX_DIR): { stop: () => void } {
  let stopped = false;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let watcher: Deno.FsWatcher | undefined;

  const scheduleRun = () => {
    if (stopped) return;
    if (debounceTimer !== undefined) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = undefined;
      void processInboxOnce(inboxDir);
    }, DEBOUNCE_MS);
  };

  void (async () => {
    await ensureDir(inboxDir);
    await processInboxOnce(inboxDir);

    if (stopped) return;
    try {
      watcher = Deno.watchFs(inboxDir, { recursive: false });
      for await (const event of watcher) {
        if (stopped) break;
        if (event.kind === "create" || event.kind === "modify" || event.kind === "rename") {
          scheduleRun();
        }
      }
    } catch (err) {
      if (!stopped) {
        console.warn("[Inbox] FsWatcher beendet, Fallback-Intervall bleibt aktiv:", err);
      }
    }
  })();

  const intervalId = setInterval(() => {
    if (!stopped) void processInboxOnce(inboxDir);
  }, POLL_INTERVAL_MS);

  console.log(`[Inbox] Überwache Ordner: ${inboxDir}`);

  return {
    stop: () => {
      stopped = true;
      clearInterval(intervalId);
      if (debounceTimer !== undefined) clearTimeout(debounceTimer);
      try {
        watcher?.close();
      } catch {
        // ignore close errors
      }
    },
  };
}
