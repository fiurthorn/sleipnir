/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { PDFDocument } from "pdf-lib";
import { extractTextFromPdf } from "../pdf.ts";
import type { DocumentMetadata, SaveDocumentPayload } from "../types.ts";
import { saveDocument } from "./documents.ts";
import { decodeBase64ToBytes, PENDING_DIR } from "./paths.ts";

export interface PendingScanMeta {
  id: string;
  createdAt: string;
  label: string;
  pageCount: number;
}

export interface PendingScan extends PendingScanMeta {
  pages: string[];
  pdfBase64?: string;
  extractedText?: string;
}

export function sanitizePendingId(id: string): string {
  return id.replace(/[^a-zA-Z0-9\-]/g, "");
}

/**
 * Speichert einen unbearbeiteten Roh-Scan in der Agent-Inbox (.pending).
 */
export async function savePendingScan(
  pages: string[],
  label?: string,
): Promise<PendingScanMeta> {
  await ensureDir(PENDING_DIR);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const cleanLabel = (label || "").trim() || `Scan ${createdAt.slice(0, 16).replace("T", " ")}`;

  const record: PendingScan = {
    id,
    createdAt,
    label: cleanLabel,
    pageCount: pages.length,
    pages,
  };

  await Deno.writeTextFile(
    join(PENDING_DIR, `${id}.json`),
    JSON.stringify(record),
  );

  return {
    id: record.id,
    createdAt: record.createdAt,
    label: record.label,
    pageCount: record.pageCount,
  };
}

/**
 * Speichert ein direktes PDF-Dokument (z. B. aus E-Mail-Anhang) in der Agent-Inbox (.pending).
 */
export async function savePendingPdf(
  pdfBase64: string,
  label?: string,
): Promise<PendingScanMeta> {
  await ensureDir(PENDING_DIR);
  const cleanB64 = pdfBase64.replace(/^data:application\/pdf;base64,/, "").replace(/\s/g, "");
  const bytes = decodeBase64ToBytes(cleanB64);
  if (bytes.byteLength < 5 || String.fromCharCode(...bytes.slice(0, 4)) !== "%PDF") {
    throw new Error("Ungültige PDF-Datei");
  }

  let pageCount = 1;
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    pageCount = Math.max(1, doc.getPageCount());
  } catch {
    pageCount = 1;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const cleanLabel = (label || "").trim() || `PDF ${createdAt.slice(0, 16).replace("T", " ")}`;
  const extractedText = await extractTextFromPdf(bytes);

  const record: PendingScan = {
    id,
    createdAt,
    label: cleanLabel,
    pageCount,
    pages: [],
    pdfBase64: cleanB64,
    ...(extractedText ? { extractedText } : {}),
  };

  await Deno.writeTextFile(
    join(PENDING_DIR, `${id}.json`),
    JSON.stringify(record),
  );

  return {
    id: record.id,
    createdAt: record.createdAt,
    label: record.label,
    pageCount: record.pageCount,
  };
}

/**
 * Listet alle offenen Roh-Scans in der Agent-Inbox (ohne Bilddaten).
 */
export async function listPendingScans(): Promise<PendingScanMeta[]> {
  await ensureDir(PENDING_DIR);
  const items: PendingScanMeta[] = [];

  try {
    for await (const entry of Deno.readDir(PENDING_DIR)) {
      if (!entry.isFile || !entry.name.endsWith(".json") || entry.name.startsWith("session_")) continue;
      try {
        const raw = await Deno.readTextFile(join(PENDING_DIR, entry.name));
        const parsed = JSON.parse(raw) as Partial<PendingScan>;
        if (!parsed.id || !parsed.createdAt) continue;
        items.push({
          id: parsed.id,
          createdAt: parsed.createdAt,
          label: parsed.label || "Unbenannter Scan",
          pageCount: parsed.pageCount ?? (Array.isArray(parsed.pages) ? parsed.pages.length : 0),
        });
      } catch {
        // defekte Datei überspringen
      }
    }
  } catch {
    // ignore
  }

  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Lädt einen offenen Roh-Scan inklusive seiner Seitenbilder.
 */
export async function getPendingScan(id: string): Promise<PendingScan | null> {
  const safeId = sanitizePendingId(id);
  if (!safeId) return null;

  try {
    const raw = await Deno.readTextFile(join(PENDING_DIR, `${safeId}.json`));
    return JSON.parse(raw) as PendingScan;
  } catch {
    return null;
  }
}

/**
 * Löscht einen offenen Roh-Scan aus der Agent-Inbox.
 */
export async function deletePendingScan(id: string): Promise<boolean> {
  const safeId = sanitizePendingId(id);
  if (!safeId) return false;

  try {
    await Deno.remove(join(PENDING_DIR, `${safeId}.json`));
    return true;
  } catch {
    return false;
  }
}

/**
 * Löscht alle offenen Roh-Scans aus der Agent-Inbox (ohne Scan-Sessions anzufassen).
 */
export async function clearPendingScans(): Promise<number> {
  await ensureDir(PENDING_DIR);
  let deleted = 0;

  for await (const entry of Deno.readDir(PENDING_DIR)) {
    if (!entry.isFile || !entry.name.endsWith(".json") || entry.name.startsWith("session_")) continue;
    try {
      await Deno.remove(join(PENDING_DIR, entry.name));
      deleted++;
    } catch {
      // bereits gelöscht oder nicht zugreifbar
    }
  }

  return deleted;
}

/**
 * Archiviert einen offenen Roh-Scan mit den vom Agent analysierten Metadaten
 * und entfernt ihn anschließend aus der Agent-Inbox.
 */
export async function archivePendingScan(
  id: string,
  metadata: Omit<SaveDocumentPayload, "pages">,
): Promise<DocumentMetadata | null> {
  const pending = await getPendingScan(id);
  if (!pending) return null;

  if (pending.pdfBase64) {
    const pdfBytes = decodeBase64ToBytes(pending.pdfBase64);
    const archived = await saveDocument({
      ...metadata,
      ocrText: metadata.ocrText || pending.extractedText || "",
      reviewed: metadata.reviewed ?? false,
      pdfBytes,
      pageCount: pending.pageCount,
    });
    await deletePendingScan(id);
    return archived;
  }

  if (pending.pages.length === 0) return null;

  const archived = await saveDocument({
    ...metadata,
    reviewed: metadata.reviewed ?? false,
    pages: pending.pages,
  });

  await deletePendingScan(id);
  return archived;
}
