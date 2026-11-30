/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureDir } from "@std/fs";
import { dirname, join } from "@std/path";
import { parse as parseYaml, stringify as stringifyYaml } from "@std/yaml";
import { parseEpisodeMarkdown, parseScriptSegments, stringifyEpisodeMarkdown } from "./parser.ts";
import type { EpisodeMeta, EpisodeSummary, LexiconEntry } from "./types.ts";

const MAX_TTS_DISK_CACHE_BYTES = 1024 * 1024 * 1024; // 1 GiB

function getBaseDataDir(): string {
  const configured = Deno.env.get("SCHATTENBILD_DATA_DIR")?.trim();
  return configured || join(Deno.cwd(), "data");
}

export function getDirs() {
  const base = getBaseDataDir();
  return {
    base,
    episodesDir: join(base, "episodes"),
    lexiconFile: join(base, "lexicon.yaml"),
    ttsCacheDir: join(base, ".tts-cache"),
    exportsDir: join(base, "exports"),
    atmoDir: join(base, "atmo"),
    loopsDir: join(base, "loops"),
  };
}

export function sanitizeId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * ACID atomic write: writes to a unique temp file in the same directory
 * and swaps via POSIX rename so no reader ever sees a partial file.
 */
export async function writeFileAtomic(targetPath: string, bytes: Uint8Array): Promise<void> {
  await ensureDir(dirname(targetPath));
  const tmpPath = `${targetPath}.tmp-${crypto.randomUUID()}`;
  try {
    await Deno.writeFile(tmpPath, bytes, { createNew: true });
    await Deno.rename(tmpPath, targetPath);
  } catch (err) {
    await Deno.remove(tmpPath).catch(() => {});
    throw err;
  }
}

export async function writeTextFileAtomic(targetPath: string, content: string): Promise<void> {
  await writeFileAtomic(targetPath, new TextEncoder().encode(content));
}

const DEFAULT_LEXICON: LexiconEntry[] = [
  { id: "lex-stefan", pattern: "Stefan", replacement: "Schtefan", caseSensitive: false, note: "Deutsche Aussprache" },
  { id: "lex-ki", pattern: "KI", replacement: "Ka-Ih", caseSensitive: true, note: "Abkürzung ausschreiben" },
  { id: "lex-2084", pattern: "2084", replacement: "zweitausendvierundachtzig", caseSensitive: false, note: "Jahreszahl" },
];

const PILOT_EPISODE_MD = `---
titel: "Akte Voss #01 – Das stumme Relais"
serie: "Akte Voss"
status: "entwurf"
ziel_dauer_min: 12
atmo_audio: "rain_night_loop.wav"
video_loops:
  - "noir_rain_window.mp4"
  - "noir_neon_alley.mp4"
  - "noir_office_smoke.mp4"
figuren:
  Voss:
    rolle: "protagonist"
    stimme: "M2"
    pitch: -0.4
    tempo: 0.98
    ton: "trocken, lakonisch, zynisch (Ich-Erzähler)"
  Lumen:
    rolle: "nebenfigur"
    stimme: "F2"
    pitch: 0.2
    tempo: 1.02
    ton: "schlagfertig, präzise, leicht ironisch"
  Schwester:
    rolle: "nebenfigur"
    stimme: "F3"
    pitch: 0.0
    tempo: 1.0
    ton: "direkt, unterkühlt, bestimmend"
plot:
  akt_1_hook:
    ort: "Sektor 4, verregnete Seitenstraße"
    inhalt: "Ich finde einen toten Kurier samt verschlüsseltem Relais; das Sperrschild vor dem Haus wurde absichtlich umgefahren."
  akt_2_zuspitzung:
    ort: "Mein Büro & Datenarchiv"
    inhalt: "Lumen knackt die äußere Schicht. Die Spur führt zur Schwester des Kuriers – ein scharfer Dialog deckt auf, dass das Relais gezielt platziert wurde."
  akt_3_pointe:
    ort: "Mein Büro, spät nachts"
    inhalt: "Der Kern des Relais ist kein Hilferuf, sondern eine Köder-Signatur für Lumen selbst. Jemand weiß, dass ich mit einer freien KI arbeitet."
---

[Szene: Regen in Sektor 4, 02:14 Uhr]

[Voss]
Der Regen in Sektor 4 fiel nicht, er schmierte sich wie kaltes Öl über die Leuchtreklamen. [0.4s] Unten am Ende der Sackgasse lag der Kurier neben seinem ausgebrannten Gleiter. Das gelbe Sperrschild am Eingang war frisch {umfahren|um-fahren} worden – Metall auf Metall, kein Bremsweg. [0.6s] Ich schlug den Kragen hoch, hob das kleine schwarze Relais auf und funkte ins Büro: Keine Papiere, keine Marken. Nur Altmetall aus dem letzten Jahrzehnt. [0.3s] Was sagt dein Bauchgefühl, Lumen?

[Lumen]
Ich habe keinen Bauch, Voss. Aber meine Heuristik sagt, dass niemand für ein leeres Relais einen Gleiter in eine Wand setzt. [0.4s] Gib mir zwanzig Sekunden am Terminal.

[Voss]
Zwei Stunden später saß die Schwester des Kuriers am anderen Ende meines Schreibtischs. Sie rührte ihren Kaffee nicht an. [0.3s] Dann fragte ich sie, warum ihr Bruder den Auftrag überhaupt angenommen hatte.

[Schwester]
Wenn du glaubst, mein Bruder hätte das Ding freiwillig transportiert, kennst du ihn schlecht. Er wollte die Daten gestern Abend nur noch schnell {wegkopieren|weck-kopieren} und verschwinden.

[Voss]
Dann hat er den falschen Zeitpunkt erwischt. [0.6s] Als die Tür hinter ihr ins Schloss fiel, flackerte mein Monitor auf – und Lumen schwieg zum ersten Mal an diesem Abend. [1.2s]
`;

let initialized = false;

export async function initSchattenbildStorage(): Promise<void> {
  if (initialized) return;
  const dirs = getDirs();
  await ensureDir(dirs.episodesDir);
  await ensureDir(dirs.ttsCacheDir);
  await ensureDir(dirs.exportsDir);
  await ensureDir(dirs.atmoDir);
  await ensureDir(dirs.loopsDir);

  try {
    await Deno.stat(dirs.lexiconFile);
  } catch {
    await writeTextFileAtomic(dirs.lexiconFile, stringifyYaml({ entries: DEFAULT_LEXICON }));
  }

  let hasEpisodes = false;
  for await (const entry of Deno.readDir(dirs.episodesDir)) {
    if (entry.isFile && entry.name.endsWith(".md")) {
      hasEpisodes = true;
      break;
    }
  }
  if (!hasEpisodes) {
    await writeTextFileAtomic(join(dirs.episodesDir, "akte-voss-01-das-stumme-relais.md"), PILOT_EPISODE_MD);
  }

  initialized = true;
}

export async function loadLexicon(): Promise<LexiconEntry[]> {
  await initSchattenbildStorage();
  const { lexiconFile } = getDirs();
  try {
    const raw = await Deno.readTextFile(lexiconFile);
    const parsed = parseYaml(raw) as { entries?: LexiconEntry[] } | null;
    return Array.isArray(parsed?.entries) ? parsed.entries : [];
  } catch {
    return [];
  }
}

export async function saveLexicon(entries: LexiconEntry[]): Promise<LexiconEntry[]> {
  await initSchattenbildStorage();
  const clean = entries
    .map((e) => ({
      id: e.id || `lex-${crypto.randomUUID().slice(0, 8)}`,
      pattern: String(e.pattern || "").trim(),
      replacement: String(e.replacement || "").trim(),
      isRegex: Boolean(e.isRegex),
      caseSensitive: Boolean(e.caseSensitive),
      note: e.note ? String(e.note).trim() : "",
    }))
    .filter((e) => e.pattern.length > 0);
  await writeTextFileAtomic(getDirs().lexiconFile, stringifyYaml({ entries: clean }));
  return clean;
}

export async function listEpisodes(): Promise<EpisodeSummary[]> {
  await initSchattenbildStorage();
  const { episodesDir } = getDirs();
  const lexicon = await loadLexicon();
  const list: EpisodeSummary[] = [];

  for await (const entry of Deno.readDir(episodesDir)) {
    if (!entry.isFile || !entry.name.endsWith(".md")) continue;
    const id = entry.name.slice(0, -3);
    const fullPath = join(episodesDir, entry.name);
    const [raw, stat] = await Promise.all([
      Deno.readTextFile(fullPath),
      Deno.stat(fullPath).catch(() => null),
    ]);
    const { meta, body } = parseEpisodeMarkdown(raw);
    const parsed = parseScriptSegments(body, lexicon);
    list.push({
      id,
      titel: meta.titel,
      serie: meta.serie,
      status: meta.status,
      zielDauerMin: meta.ziel_dauer_min,
      wordCount: parsed.wordCount,
      estimatedSeconds: parsed.estimatedSeconds,
      updatedAt: stat?.mtime?.toISOString() ?? new Date().toISOString(),
    });
  }

  return list.sort((a, b) => a.titel.localeCompare(b.titel));
}

export async function getEpisode(id: string): Promise<
  {
    id: string;
    rawMarkdown: string;
    meta: EpisodeMeta;
    body: string;
  } | null
> {
  await initSchattenbildStorage();
  const safe = sanitizeId(id);
  if (!safe) return null;
  const fullPath = join(getDirs().episodesDir, `${safe}.md`);
  try {
    const rawMarkdown = await Deno.readTextFile(fullPath);
    const { meta, body } = parseEpisodeMarkdown(rawMarkdown);
    return { id: safe, rawMarkdown, meta, body };
  } catch {
    return null;
  }
}

export async function saveEpisodeRaw(id: string, rawMarkdown: string): Promise<{
  id: string;
  rawMarkdown: string;
  meta: EpisodeMeta;
  body: string;
}> {
  await initSchattenbildStorage();
  const parsed = parseEpisodeMarkdown(rawMarkdown);
  const safe = sanitizeId(id || parsed.meta.titel) || `folge-${crypto.randomUUID().slice(0, 8)}`;
  let meta = parsed.meta;
  if (!parsed.metaValid) {
    const existing = await getEpisode(safe);
    if (existing) meta = existing.meta;
  }
  const normalized = stringifyEpisodeMarkdown(meta, parsed.body);
  await writeTextFileAtomic(join(getDirs().episodesDir, `${safe}.md`), normalized);
  return { id: safe, rawMarkdown: normalized, meta, body: parsed.body };
}

export async function deleteEpisode(id: string): Promise<boolean> {
  await initSchattenbildStorage();
  const safe = sanitizeId(id);
  if (!safe) return false;
  try {
    await Deno.remove(join(getDirs().episodesDir, `${safe}.md`));
    return true;
  } catch {
    return false;
  }
}

// ACID Disk TTS Cache
export async function computeTtsHash(voice: string, text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${voice}|${text}`));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function isValidWav(bytes: Uint8Array): boolean {
  if (bytes.length < 44) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) return false;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = view.getUint32(offset, false);
    const size = view.getUint32(offset + 4, true);
    if (id === 0x64617461) return size > 0 && offset + 8 < bytes.length;
    offset += 8 + size + (size % 2);
  }
  return false;
}

export async function readTtsCache(hash: string): Promise<Uint8Array | null> {
  await initSchattenbildStorage();
  const filePath = join(getDirs().ttsCacheDir, `${hash}.wav`);
  try {
    const bytes = await Deno.readFile(filePath);
    if (!isValidWav(bytes)) {
      await Deno.remove(filePath).catch(() => {});
      return null;
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function writeTtsCache(hash: string, bytes: Uint8Array): Promise<void> {
  await initSchattenbildStorage();
  if (!isValidWav(bytes)) return;
  const { ttsCacheDir } = getDirs();
  await writeFileAtomic(join(ttsCacheDir, `${hash}.wav`), bytes);

  let total = 0;
  const items: { path: string; size: number; mtimeMs: number }[] = [];
  for await (const entry of Deno.readDir(ttsCacheDir)) {
    if (!entry.isFile || !entry.name.endsWith(".wav")) continue;
    const path = join(ttsCacheDir, entry.name);
    const stat = await Deno.stat(path).catch(() => null);
    if (!stat) continue;
    total += stat.size;
    items.push({ path, size: stat.size, mtimeMs: stat.mtime?.getTime() ?? 0 });
  }
  if (total <= MAX_TTS_DISK_CACHE_BYTES) return;
  items.sort((a, b) => a.mtimeMs - b.mtimeMs);
  for (const item of items) {
    if (total <= MAX_TTS_DISK_CACHE_BYTES) break;
    await Deno.remove(item.path).catch(() => {});
    total -= item.size;
  }
}

export async function saveEpisodeExportFile(episodeId: string, fileName: string, bytes: Uint8Array): Promise<void> {
  await initSchattenbildStorage();
  const safeEp = sanitizeId(episodeId);
  const safeFile = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!safeEp || !safeFile) return;
  await writeFileAtomic(join(getDirs().exportsDir, safeEp, safeFile), bytes);
}

export async function listEpisodeExports(episodeId: string): Promise<{ fileName: string; sizeBytes: number; updatedAt: string }[]> {
  await initSchattenbildStorage();
  const safeEp = sanitizeId(episodeId);
  if (!safeEp) return [];
  const dir = join(getDirs().exportsDir, safeEp);
  const out: { fileName: string; sizeBytes: number; updatedAt: string }[] = [];
  try {
    for await (const entry of Deno.readDir(dir)) {
      if (!entry.isFile || entry.name.includes(".tmp-")) continue;
      const stat = await Deno.stat(join(dir, entry.name)).catch(() => null);
      if (!stat) continue;
      out.push({
        fileName: entry.name,
        sizeBytes: stat.size,
        updatedAt: stat.mtime?.toISOString() ?? new Date().toISOString(),
      });
    }
  } catch {
    return [];
  }
  return out.sort((a, b) => a.fileName.localeCompare(b.fileName));
}

export async function readEpisodeExportFile(episodeId: string, fileName: string): Promise<Uint8Array | null> {
  await initSchattenbildStorage();
  const safeEp = sanitizeId(episodeId);
  const safeFile = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!safeEp || !safeFile || safeFile.includes("..")) return null;
  try {
    return await Deno.readFile(join(getDirs().exportsDir, safeEp, safeFile));
  } catch {
    return null;
  }
}

export async function listMediaAssets(kind: "atmo" | "loops"): Promise<{ fileName: string; sizeBytes: number }[]> {
  await initSchattenbildStorage();
  const dir = kind === "atmo" ? getDirs().atmoDir : getDirs().loopsDir;
  const out: { fileName: string; sizeBytes: number }[] = [];
  try {
    for await (const entry of Deno.readDir(dir)) {
      if (!entry.isFile || entry.name.includes(".tmp-")) continue;
      const stat = await Deno.stat(join(dir, entry.name)).catch(() => null);
      if (!stat) continue;
      out.push({ fileName: entry.name, sizeBytes: stat.size });
    }
  } catch {
    return [];
  }
  return out.sort((a, b) => a.fileName.localeCompare(b.fileName));
}

export async function saveMediaAsset(kind: "atmo" | "loops", fileName: string, bytes: Uint8Array): Promise<string> {
  await initSchattenbildStorage();
  const safeFile = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!safeFile || safeFile.includes("..")) throw new Error("Ungültiger Dateiname");
  const dir = kind === "atmo" ? getDirs().atmoDir : getDirs().loopsDir;
  await writeFileAtomic(join(dir, safeFile), bytes);
  return safeFile;
}

export async function deleteEpisodeExportFile(episodeId: string, fileName: string): Promise<boolean> {
  await initSchattenbildStorage();
  const safeEp = sanitizeId(episodeId);
  const safeFile = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!safeEp || !safeFile || safeFile.includes("..")) return false;
  try {
    await Deno.remove(join(getDirs().exportsDir, safeEp, safeFile));
    return true;
  } catch {
    return false;
  }
}

export async function deleteMediaAsset(kind: "atmo" | "loops", fileName: string): Promise<boolean> {
  await initSchattenbildStorage();
  const safeFile = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!safeFile || safeFile.includes("..")) return false;
  const dir = kind === "atmo" ? getDirs().atmoDir : getDirs().loopsDir;
  try {
    await Deno.remove(join(dir, safeFile));
    return true;
  } catch {
    return false;
  }
}
