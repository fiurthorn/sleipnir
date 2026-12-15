/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { join, relative } from "node:path";
import { PersistentSearchIndex, type SyncEntry } from "@sleipnir/core/search";

export type HermesSegment = "audiobooks" | "music" | "video" | "literatur" | "images" | "dokumente";

export interface HermesDoc {
  id: string;
  title: string;
  relPath: string;
  segment: HermesSegment;
  kind: "file" | "album" | "dir";
  ext: string;
  itemCount: number;
}

export interface HermesSearchHit {
  title: string;
  segment: HermesSegment;
  kind: "file" | "album" | "dir";
  path: string;
  url: string;
  vlcUrl?: string;
  ext?: string;
  itemCount?: number;
  score: number;
}

export interface HermesSearchOptions {
  dataDir?: string;
  baseUrl?: string;
  indexPath?: string;
  segments?: HermesSegment[];
  syncTtlMs?: number;
}

const DEFAULT_SEGMENTS: HermesSegment[] = [
  "audiobooks",
  "music",
  "video",
  "literatur",
  "images",
  "dokumente",
];

const EXCLUDED_DIR_NAMES = new Set(["private", ".git", "node_modules", "__pycache__"]);

const MEDIA_EXTS = new Set([
  ".mp3",
  ".ogg",
  ".oga",
  ".opus",
  ".flac",
  ".m4a",
  ".m4b",
  ".wma",
  ".wav",
  ".mp4",
  ".mkv",
  ".avi",
  ".webm",
  ".mov",
  ".mpg",
  ".mpeg",
  ".m4v",
  ".flv",
  ".ogv",
]);

const BOOK_EXTS = new Set([
  ".epub",
  ".pdf",
  ".txt",
  ".md",
  ".rtf",
  ".doc",
  ".docx",
  ".lit",
  ".mobi",
  ".azw3",
]);

const DEFAULT_SYNC_TTL_MS = 5 * 60 * 1000;

function encodeUrlPath(relPath: string, trailingSlash: boolean): string {
  const encoded = relPath
    .split("/")
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join("/");
  return trailingSlash ? `${encoded}/` : encoded;
}

function getExt(name: string): string {
  const idx = name.lastIndexOf(".");
  if (idx <= 0) return "";
  return name.slice(idx).toLowerCase();
}

function shouldIndexFile(segment: HermesSegment, ext: string): boolean {
  if (segment === "images") return false;
  if (segment === "audiobooks" || segment === "music" || segment === "video") {
    return MEDIA_EXTS.has(ext);
  }
  if (segment === "literatur") {
    return BOOK_EXTS.has(ext);
  }
  return true;
}

function isMediaFile(segment: HermesSegment, kind: HermesDoc["kind"], ext: string): boolean {
  if (kind !== "file") return false;
  if (segment !== "audiobooks" && segment !== "music" && segment !== "video") return false;
  return MEDIA_EXTS.has(ext);
}

/**
 * Collects indexable SyncEntries for a single Hermes segment (read-only).
 */
async function collectSegmentEntries(
  dataDir: string,
  segment: HermesSegment,
): Promise<SyncEntry<HermesDoc>[]> {
  const segRoot = join(dataDir, segment);
  try {
    const stat = await Deno.stat(segRoot);
    if (!stat.isDirectory) return [];
  } catch {
    return [];
  }

  const entries: SyncEntry<HermesDoc>[] = [];

  async function walk(dirPath: string): Promise<void> {
    let dirEntries: Deno.DirEntry[];
    try {
      dirEntries = [];
      for await (const entry of Deno.readDir(dirPath)) {
        dirEntries.push(entry);
      }
    } catch {
      return;
    }

    let directFileCount = 0;
    const subDirs: string[] = [];

    for (const entry of dirEntries) {
      if (entry.name.startsWith(".")) continue;
      if (entry.isDirectory) {
        if (!EXCLUDED_DIR_NAMES.has(entry.name.toLowerCase())) {
          subDirs.push(join(dirPath, entry.name));
        }
        continue;
      }
      if (!entry.isFile) continue;

      directFileCount++;
      const ext = getExt(entry.name);
      if (!shouldIndexFile(segment, ext)) continue;

      const fullPath = join(dirPath, entry.name);
      const relPath = relative(dataDir, fullPath).replaceAll("\\", "/");
      let mtimeMs = 0;
      try {
        const st = await Deno.stat(fullPath);
        mtimeMs = st.mtime?.getTime() ?? 0;
      } catch {
        continue;
      }

      const title = ext ? entry.name.slice(0, -ext.length) : entry.name;
      entries.push({
        id: relPath,
        mtimeMs,
        load: () =>
          Promise.resolve({
            id: relPath,
            title,
            relPath,
            segment,
            kind: "file",
            ext,
            itemCount: 0,
          }),
      });
    }

    // Index non-root directories (as albums for images/, or browsable dirs for others)
    if (dirPath !== segRoot) {
      const relDir = relative(dataDir, dirPath).replaceAll("\\", "/");
      const dirName = dirPath.slice(dirPath.lastIndexOf("/") + 1);
      if (segment !== "images" || directFileCount > 0) {
        let mtimeMs = 0;
        try {
          const st = await Deno.stat(dirPath);
          mtimeMs = st.mtime?.getTime() ?? 0;
        } catch {
          mtimeMs = 0;
        }
        const kind: HermesDoc["kind"] = segment === "images" ? "album" : "dir";
        entries.push({
          id: `${relDir}/`,
          mtimeMs: mtimeMs + directFileCount,
          load: () =>
            Promise.resolve({
              id: `${relDir}/`,
              title: dirName,
              relPath: relDir,
              segment,
              kind,
              ext: "",
              itemCount: directFileCount,
            }),
        });
      }
    }

    for (const sub of subDirs) {
      await walk(sub);
    }
  }

  await walk(segRoot);
  return entries;
}

/**
 * Read-only search service over Hermes srv/data segments using MiniSearch.
 */
export class HermesSearchService {
  private readonly dataDir: string;
  private readonly baseUrl: string;
  private readonly segments: HermesSegment[];
  private readonly syncTtlMs: number;
  private readonly index: PersistentSearchIndex<HermesDoc>;
  private lastSyncAt = 0;
  private syncInFlight: Promise<void> | null = null;

  constructor(options: HermesSearchOptions = {}) {
    this.dataDir = options.dataDir ?? Deno.env.get("HERMES_DATA_DIR") ?? "/home/fiurthorn/hermes/srv/data";
    const rawBase = options.baseUrl ?? Deno.env.get("HERMES_BASE_URL") ?? "https://mate.fiurthorn.de/data";
    this.baseUrl = rawBase.replace(/\/+$/, "");
    this.segments = options.segments ?? parseConfiguredSegments();
    this.syncTtlMs = options.syncTtlMs ?? DEFAULT_SYNC_TTL_MS;

    const persistPath = options.indexPath ?? Deno.env.get("HERMES_INDEX_PATH") ?? "data/hermes-search-index.json";
    this.index = new PersistentSearchIndex<HermesDoc>({
      fields: ["title", "relPath", "segment"],
      storeFields: ["title", "relPath", "segment", "kind", "ext", "itemCount"],
      boost: { title: 2 },
      persistPath,
    });
  }

  ensureSynced(force = false): Promise<void> {
    const now = Date.now();
    if (!force && this.lastSyncAt > 0 && now - this.lastSyncAt < this.syncTtlMs) {
      return Promise.resolve();
    }
    if (this.syncInFlight) {
      return this.syncInFlight;
    }
    this.syncInFlight = (async () => {
      try {
        const allEntries: SyncEntry<HermesDoc>[] = [];
        for (const seg of this.segments) {
          const segEntries = await collectSegmentEntries(this.dataDir, seg);
          allEntries.push(...segEntries);
        }
        await this.index.syncFromEntries(allEntries);
        this.lastSyncAt = Date.now();
      } finally {
        this.syncInFlight = null;
      }
    })();
    return this.syncInFlight;
  }

  async search(query: string, segment?: HermesSegment, limit = 8): Promise<HermesSearchHit[]> {
    const cleanQuery = query.trim();
    if (!cleanQuery) return [];

    await this.ensureSynced();

    const safeLimit = Math.min(Math.max(1, limit), 20);
    const rawHits = this.index.search(cleanQuery, safeLimit * 3);

    const filtered = segment ? rawHits.filter((h) => h.doc.segment === segment) : rawHits;

    return filtered.slice(0, safeLimit).map((hit) => {
      const { doc } = hit;
      const isDir = doc.kind !== "file";
      const url = `${this.baseUrl}/${encodeUrlPath(doc.relPath, isDir)}`;
      const item: HermesSearchHit = {
        title: doc.title,
        segment: doc.segment,
        kind: doc.kind,
        path: doc.relPath,
        url,
        score: Math.round(hit.score * 100) / 100,
      };
      if (doc.ext) {
        item.ext = doc.ext;
      }
      if (isDir && doc.itemCount > 0) {
        item.itemCount = doc.itemCount;
      }
      if (isMediaFile(doc.segment, doc.kind, doc.ext)) {
        item.vlcUrl = `vlc://${url}`;
      }
      return item;
    });
  }
}

function parseConfiguredSegments(): HermesSegment[] {
  const raw = Deno.env.get("HERMES_SEGMENTS");
  if (!raw?.trim()) return DEFAULT_SEGMENTS;
  const allowed = new Set<string>(DEFAULT_SEGMENTS);
  const parsed = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is HermesSegment => allowed.has(s));
  return parsed.length > 0 ? parsed : DEFAULT_SEGMENTS;
}

let sharedService: HermesSearchService | null = null;

export function getSharedHermesSearchService(): HermesSearchService {
  if (!sharedService) {
    sharedService = new HermesSearchService();
  }
  return sharedService;
}
