/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { PersistentSearchIndex } from "@sleipnir/core/search";
import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import type { DocumentMetadata } from "../types.ts";
import { listAllDocuments } from "./documents.ts";
import { DOCUMENTS_DIR, getSidecarRelPath, initStorage, PENDING_DIR } from "./paths.ts";
import { type PendingScanMeta, sanitizePendingId, savePendingScan } from "./pending.ts";

interface ScanSearchDoc {
  id: string;
  title: string;
  sender: string;
  category: string;
  tags: string;
  summary: string;
  targetPath: string;
  ocrText: string;
}

const scanSearchIndex = new PersistentSearchIndex<ScanSearchDoc>({
  fields: ["title", "sender", "tags", "category", "summary", "targetPath", "ocrText"],
  storeFields: ["id"],
  boost: {
    title: 4,
    sender: 3,
    tags: 3,
    category: 2,
    summary: 2,
    targetPath: 1.5,
    ocrText: 1,
  },
  persistPath: join(DOCUMENTS_DIR, ".search-index.json"),
});

export interface ScanSession {
  token: string;
  createdAt: string;
  expiresAt: string;
  label: string;
  status: "open" | "submitted";
  pendingScanId?: string;
}

async function cleanupExpiredSessions(maxAgeMs = 60 * 60_000): Promise<void> {
  try {
    const cutoff = Date.now() - maxAgeMs;
    for await (const entry of Deno.readDir(PENDING_DIR)) {
      if (!entry.isFile || !entry.name.startsWith("session_") || !entry.name.endsWith(".json")) {
        continue;
      }
      const fullPath = join(PENDING_DIR, entry.name);
      try {
        const raw = await Deno.readTextFile(fullPath);
        const session = JSON.parse(raw) as Partial<ScanSession>;
        if (!session.expiresAt || Date.parse(session.expiresAt) < cutoff) {
          await Deno.remove(fullPath);
        }
      } catch {
        // defekte Session-Datei aufräumen
        await Deno.remove(fullPath).catch(() => {});
      }
    }
  } catch {
    // ignore
  }
}

/**
 * Erstellt eine zeitlich begrenzte Upload-/Scan-Session (Standard: 10 Minuten).
 */
export async function createScanSession(
  label?: string,
  ttlMinutes = 10,
): Promise<ScanSession> {
  await ensureDir(PENDING_DIR);
  await cleanupExpiredSessions();
  const token = crypto.randomUUID().replace(/-/g, "");
  const now = Date.now();
  const createdAt = new Date(now).toISOString();
  const expiresAt = new Date(now + ttlMinutes * 60_000).toISOString();
  const cleanLabel = (label || "").trim() || `Scan-Session ${createdAt.slice(11, 16)}`;

  const session: ScanSession = {
    token,
    createdAt,
    expiresAt,
    label: cleanLabel,
    status: "open",
  };

  await Deno.writeTextFile(
    join(PENDING_DIR, `session_${token}.json`),
    JSON.stringify(session),
  );

  return session;
}

/**
 * Liest eine Scan-Session und prüft, ob sie noch existiert und nicht abgelaufen ist.
 */
export async function getScanSession(token: string): Promise<ScanSession | null> {
  const safeToken = sanitizePendingId(token);
  if (!safeToken) return null;

  const filePath = join(PENDING_DIR, `session_${safeToken}.json`);
  try {
    const raw = await Deno.readTextFile(filePath);
    const session = JSON.parse(raw) as ScanSession;
    if (Date.now() > Date.parse(session.expiresAt)) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

/**
 * Reicht gescannte Seiten über eine gültige Scan-Session in die Agent-Inbox ein.
 */
export async function submitScanSession(
  token: string,
  pages: string[],
  labelOverride?: string,
): Promise<{ session: ScanSession; pending: PendingScanMeta } | null> {
  const session = await getScanSession(token);
  if (!session || session.status !== "open") return null;

  const pending = await savePendingScan(pages, labelOverride || session.label);
  const updated: ScanSession = {
    ...session,
    status: "submitted",
    pendingScanId: pending.id,
  };

  await Deno.writeTextFile(
    join(PENDING_DIR, `session_${session.token}.json`),
    JSON.stringify(updated),
  );

  return { session: updated, pending };
}

/**
 * Durchsucht archivierte Dokumente via MiniSearch (Title/Sender/Tags geboostet).
 */
export async function searchDocuments(
  query: string,
  options?: { category?: string; folder?: string; limit?: number; includeInactive?: boolean },
): Promise<Array<DocumentMetadata & { score: number }>> {
  await initStorage();
  const docs = await listAllDocuments();
  const byId = new Map(docs.map((d) => [d.id, d]));

  const entries = await Promise.all(
    docs.map(async (doc) => {
      const sidecarPath = join(DOCUMENTS_DIR, getSidecarRelPath(doc));
      const stat = await Deno.stat(sidecarPath).catch(() => null);
      const mtimeMs = stat?.mtime?.getTime() ?? 0;
      return {
        id: doc.id,
        mtimeMs,
        load: (): Promise<ScanSearchDoc> =>
          Promise.resolve({
            id: doc.id,
            title: doc.title,
            sender: doc.sender ?? "",
            category: doc.category,
            tags: doc.tags.join(" "),
            summary: doc.summary ?? "",
            targetPath: doc.targetPath ?? "",
            ocrText: doc.ocrText ?? "",
          }),
      };
    }),
  );

  await scanSearchIndex.syncFromEntries(entries);
  const hits = scanSearchIndex.search(query, Math.max(options?.limit ?? 50, 100));

  const results: Array<DocumentMetadata & { score: number }> = [];
  for (const hit of hits) {
    const doc = byId.get(hit.id);
    if (!doc) continue;
    if (!options?.includeInactive && doc.inactive === true) continue;
    if (options?.category && doc.category.toLowerCase() !== options.category.toLowerCase()) continue;
    if (options?.folder !== undefined && (doc.targetPath || "") !== options.folder) continue;
    results.push({ ...doc, score: Number(hit.score.toFixed(2)) });
    if (results.length >= (options?.limit ?? 50)) break;
  }

  return results;
}
