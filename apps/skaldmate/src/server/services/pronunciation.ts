/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { join } from "@std/path";
import { parse as parseYaml, stringify as stringifyYaml } from "@std/yaml";
import { z } from "zod";
import { writeFileAtomic } from "./tts-cache.ts";
import type { TtsEngineId } from "./tts.ts";

export const pronunciationEntrySchema = z.object({
  id: z.string().trim().min(1).max(64),
  term: z.string().trim().min(1).max(120),
  language: z.string().trim().min(2).max(16).default("de"),
  ipa: z.string().trim().max(240).default(""),
  respelling: z.string().trim().max(240).default(""),
  caseSensitive: z.boolean().default(false),
  scope: z.enum(["global", "session"]).default("global"),
  scopeId: z.string().trim().max(120).optional(),
  note: z.string().trim().max(200).optional(),
});

export type PronunciationEntry = z.infer<typeof pronunciationEntrySchema>;

function getPronunciationBaseDir(): string {
  const configured = Deno.env.get("SKALDMATE_DATA_DIR")?.trim();
  return configured || join(Deno.cwd(), "data");
}

function sanitizeScopeId(scopeId: string): string {
  return scopeId.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function getLexiconFilePath(
  scope: "global" | "session",
  scopeId?: string,
): string {
  const base = getPronunciationBaseDir();
  if (scope === "session" && scopeId?.trim()) {
    return join(
      base,
      "pronunciation",
      `${sanitizeScopeId(scopeId.trim())}.yaml`,
    );
  }
  return join(base, "pronunciation.yaml");
}

async function readLexiconYaml(
  filePath: string,
): Promise<PronunciationEntry[]> {
  try {
    const raw = await Deno.readTextFile(filePath);
    const parsed = parseYaml(raw) as { entries?: unknown[] } | null;
    if (!parsed || !Array.isArray(parsed.entries)) return [];
    const out: PronunciationEntry[] = [];
    for (const item of parsed.entries) {
      const check = pronunciationEntrySchema.safeParse(item);
      if (check.success) out.push(check.data);
    }
    return out;
  } catch {
    return [];
  }
}

export async function loadPronunciationEntries(
  scopeId?: string,
): Promise<PronunciationEntry[]> {
  const globalEntries = await readLexiconYaml(getLexiconFilePath("global"));
  if (!scopeId?.trim()) return globalEntries;
  const sessionEntries = await readLexiconYaml(
    getLexiconFilePath("session", scopeId),
  );
  return [...sessionEntries, ...globalEntries];
}

export async function savePronunciationEntries(
  entries: PronunciationEntry[],
  scope: "global" | "session",
  scopeId?: string,
): Promise<PronunciationEntry[]> {
  if (scope === "session" && !scopeId?.trim()) {
    throw new Error("scopeId ist für Session-Einträge erforderlich.");
  }
  const clean: PronunciationEntry[] = [];
  for (const item of entries) {
    const parsed = pronunciationEntrySchema.safeParse({
      ...item,
      scope,
      scopeId: scope === "session" ? scopeId?.trim() : undefined,
    });
    if (parsed.success) clean.push(parsed.data);
  }
  const target = getLexiconFilePath(scope, scopeId);
  const yaml = stringifyYaml({ entries: clean });
  await writeFileAtomic(target, new TextEncoder().encode(yaml));
  return clean;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderEntryForEngine(
  entry: PronunciationEntry,
  engine: TtsEngineId,
  fallbackWord: string,
): string {
  if (engine === "piper") {
    const cleanIpa = entry.ipa.replace(/^\[+|\]+$/g, "").trim();
    if (cleanIpa) return `[[ ${cleanIpa} ]]`;
    return entry.respelling.trim() || fallbackWord;
  }
  return entry.respelling.trim() || fallbackWord;
}

const PROTECTED_AND_WORD_PATTERN =
  "\\[\\[[\\s\\S]*?\\]\\]|\\{\\{\\s*(?:sl|gm)\\s*:[\\s\\S]*?\\}\\}|(?<!\\[)\\[[^\\[\\]\\n]+\\](?!\\])|[\\p{L}\\p{N}]+(?:[-'’][\\p{L}\\p{N}]+)*";

/**
 * Single-pass in-place pronunciation replacement using String.prototype.replace.
 * Scans from word boundary to word boundary (keeping internal hyphens/apostrophes
 * attached to words), preserves [[ IPA ]], {{sl:...}}, {{gm:...}}, and [...]
 * director instructions untouched, and returns non-matching words unchanged.
 */
export function applyPronunciationLexicon(
  text: string,
  entries: PronunciationEntry[],
  engine: TtsEngineId,
): string {
  if (!text || entries.length === 0) return text;

  const exactMap = new Map<string, PronunciationEntry>();
  const lowerMap = new Map<string, PronunciationEntry>();
  const multiWordTerms: string[] = [];

  for (const entry of entries) {
    const term = entry.term.trim();
    if (!term) continue;
    if (entry.caseSensitive) {
      if (!exactMap.has(term)) exactMap.set(term, entry);
    } else {
      const lower = term.toLowerCase();
      if (!lowerMap.has(lower)) lowerMap.set(lower, entry);
    }
    if (/\s/.test(term)) {
      multiWordTerms.push(term);
    }
  }

  let patternSrc = PROTECTED_AND_WORD_PATTERN;
  if (multiWordTerms.length > 0) {
    const sortedMulti = [...new Set(multiWordTerms)]
      .sort((a, b) => b.length - a.length)
      .map((t) => `(?<![\\p{L}\\p{N}_])${escapeRegExp(t)}(?![\\p{L}\\p{N}_])`);
    // Protected blocks first, then multi-word phrases, then single words
    patternSrc = `\\[\\[[\\s\\S]*?\\]\\]|\\{\\{\\s*(?:sl|gm)\\s*:[\\s\\S]*?\\}\\}|(?<!\\[)\\[[^\\[\\]\\n]+\\](?!\\])|${
      sortedMulti.join(
        "|",
      )
    }|[\\p{L}\\p{N}]+(?:[-'’][\\p{L}\\p{N}]+)*`;
  }

  const regex = new RegExp(patternSrc, "gu");

  return text.replace(regex, (match) => {
    // Keep existing [[ IPA ]], {{sl:...}}, {{gm:...}}, and [...] director instructions intact
    if (
      match.startsWith("[[") ||
      match.startsWith("{{") ||
      match.startsWith("[")
    ) {
      return match;
    }
    const hit = exactMap.get(match) ?? lowerMap.get(match.toLowerCase());
    if (!hit) return match;
    return renderEntryForEngine(hit, engine, match);
  });
}

export interface IpaValidationResult {
  valid: boolean;
  tokens: string[];
  unknownPhonemes: string[];
}

/**
 * Validates an IPA string against the active Piper voice's `phoneme_id_map`.
 * Matches multi-character phonemes (e.g. diphthongs like aɪ, aʊ) greedily.
 */
export function validateIpaAgainstPhonemeMap(
  ipa: string,
  phonemeInventory: Set<string> | null,
): IpaValidationResult {
  const cleaned = ipa.replace(/^[\s/[\]]+|[\s/[\]]+$/g, "").trim();
  if (!cleaned) {
    return { valid: false, tokens: [], unknownPhonemes: [] };
  }
  if (!phonemeInventory || phonemeInventory.size === 0) {
    const chars = Array.from(cleaned);
    return { valid: true, tokens: chars, unknownPhonemes: [] };
  }

  const multiCharKeys = Array.from(phonemeInventory)
    .filter((k) => k.length > 1)
    .sort((a, b) => b.length - a.length);

  const tokens: string[] = [];
  const unknownSet = new Set<string>();
  let idx = 0;

  while (idx < cleaned.length) {
    const slice = cleaned.slice(idx);
    const multiMatch = multiCharKeys.find((k) => slice.startsWith(k));
    if (multiMatch) {
      tokens.push(multiMatch);
      idx += multiMatch.length;
      continue;
    }
    const cp = cleaned.codePointAt(idx);
    if (!cp) break;
    const ch = String.fromCodePoint(cp);
    tokens.push(ch);
    if (!phonemeInventory.has(ch) && !/\s/.test(ch)) {
      unknownSet.add(ch);
    }
    idx += ch.length;
  }

  const unknownPhonemes = Array.from(unknownSet);
  return {
    valid: unknownPhonemes.length === 0,
    tokens,
    unknownPhonemes,
  };
}

export interface WiktionaryIpaLookupResult {
  term: string;
  language: string;
  ipa: string;
  candidates: string[];
  source: string;
}

function cleanExtractedIpa(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, "")
    .replace(/&[^;]+;/g, "")
    .replace(/^[\s/[\]…]+|[\s/[\]…]+$/g, "")
    .trim();
}

/**
 * Queries Wiktionary's REST HTML endpoint (with MediaWiki Action API fallback)
 * to fetch IPA transcriptions for a given term.
 */
export async function lookupWiktionaryIpa(
  term: string,
  language = "de",
): Promise<WiktionaryIpaLookupResult> {
  const cleanTerm = term.trim();
  const lang = language.toLowerCase().startsWith("en") ? "en" : "de";
  if (!cleanTerm) {
    return {
      term: cleanTerm,
      language: lang,
      ipa: "",
      candidates: [],
      source: "",
    };
  }

  const candidates = new Set<string>();
  const encoded = encodeURIComponent(cleanTerm);
  const restUrl = `https://${lang}.wiktionary.org/api/rest_v1/page/html/${encoded}`;

  try {
    const res = await fetch(restUrl, {
      headers: {
        "User-Agent": "Skaldmate-TTS/1.0 (local pronunciation helper)",
      },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const html = await res.text();
      const ipaMatches = html.matchAll(
        /class="[^"]*\bIPA\b[^"]*"[^>]*>([\s\S]*?)<\/span>/gi,
      );
      for (const m of ipaMatches) {
        const cleaned = cleanExtractedIpa(m[1]);
        if (cleaned && cleaned.length <= 80 && !cleaned.includes("…")) {
          candidates.add(cleaned);
        }
      }
      if (candidates.size > 0) {
        const list = Array.from(candidates);
        return {
          term: cleanTerm,
          language: lang,
          ipa: list[0],
          candidates: list,
          source: restUrl,
        };
      }
    }
  } catch {
    // Fallback to action API below
  }

  const actionUrl = `https://${lang}.wiktionary.org/w/api.php?action=parse&page=${encoded}&prop=wikitext&format=json`;
  try {
    const res = await fetch(actionUrl, {
      headers: {
        "User-Agent": "Skaldmate-TTS/1.0 (local pronunciation helper)",
      },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        parse?: { wikitext?: { "*"?: string } };
      } | null;
      const wikitext = data?.parse?.wikitext?.["*"] || "";
      const templateMatches = wikitext.matchAll(
        /\{\{(?:Lautschrift|IPA)\|([^|}\n]+)/gi,
      );
      for (const m of templateMatches) {
        const cleaned = cleanExtractedIpa(m[1]);
        if (cleaned && cleaned.length <= 80 && !cleaned.includes("…")) {
          candidates.add(cleaned);
        }
      }
    }
  } catch {
    // Return empty result on network timeout/error
  }

  const list = Array.from(candidates);
  return {
    term: cleanTerm,
    language: lang,
    ipa: list[0] || "",
    candidates: list,
    source: list.length > 0 ? actionUrl : "",
  };
}
