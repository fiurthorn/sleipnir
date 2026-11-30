/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { parse as parseYaml, stringify as stringifyYaml } from "@std/yaml";
import { type EpisodeMeta, episodeMetaSchema, type LexiconEntry, type ParsedScriptResult, type ParsedSegment } from "./types.ts";

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const SCENE_TAG_RE = /^\[Szene:\s*(.+?)\]$/i;
const PAUSE_TOKEN_RE = /\[(\d+(?:[.,]\d+)?)\s*(ms|s)\]/gi;
const SPEAKER_LINE_RE = /^\[([^\[\]\n]+)\]$/;
const INLINE_DISAMBIG_RE = /\{([^{}|\n]+)\|([^{}|\n]+)\}/g;
const HAS_WORD_CHAR_RE = /[\p{L}\p{N}]/u;

export function parseEpisodeMarkdown(rawMarkdown: string): {
  meta: EpisodeMeta;
  body: string;
  hasFrontmatter: boolean;
  metaValid: boolean;
} {
  const match = rawMarkdown.match(FRONTMATTER_RE);
  if (!match) {
    return {
      meta: episodeMetaSchema.parse({ titel: "Unbenannte Episode" }),
      body: rawMarkdown.trim(),
      hasFrontmatter: false,
      metaValid: false,
    };
  }
  let rawYaml: unknown = {};
  let yamlOk = true;
  try {
    rawYaml = parseYaml(match[1]) ?? {};
  } catch {
    yamlOk = false;
  }
  const parsed = yamlOk ? episodeMetaSchema.safeParse(rawYaml) : { success: false as const };
  const meta = parsed.success ? parsed.data : episodeMetaSchema.parse({ titel: "Unbenannte Episode" });
  return {
    meta,
    body: match[2].trimStart(),
    hasFrontmatter: true,
    metaValid: parsed.success,
  };
}

export function stringifyEpisodeMarkdown(meta: EpisodeMeta, body: string): string {
  const validated = episodeMetaSchema.parse(meta);
  const yamlBlock = stringifyYaml(validated).trimEnd();
  return `---\n${yamlBlock}\n---\n\n${body.trimStart()}`;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function applyPronunciationLexicon(text: string, lexicon: LexiconEntry[]): string {
  let out = text;
  for (const entry of lexicon) {
    const pattern = entry.pattern?.trim();
    if (!pattern) continue;
    const flags = entry.caseSensitive ? "g" : "gi";
    try {
      const regex = entry.isRegex
        ? new RegExp(pattern, flags)
        : new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegExp(pattern)}(?![\\p{L}\\p{N}_])`, `${flags}u`);
      out = out.replace(regex, entry.replacement);
    } catch {
      // Ignore invalid regex patterns from user input
    }
  }
  return out;
}

function resolveInlineDisambiguation(text: string): { subtitleText: string; ttsRawText: string } {
  const subtitleText = text.replace(INLINE_DISAMBIG_RE, (_m, orig: string) => orig.trim());
  const ttsRawText = text.replace(INLINE_DISAMBIG_RE, (_m, _orig: string, spoken: string) => spoken.trim());
  return { subtitleText, ttsRawText };
}

function parsePauseToMs(rawNum: string, unit: string): number {
  const val = Number(rawNum.replace(",", "."));
  if (!Number.isFinite(val) || val < 0) return 0;
  return unit.toLowerCase() === "ms" ? Math.round(val) : Math.round(val * 1000);
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter((w) => HAS_WORD_CHAR_RE.test(w)).length;
}

export function parseScriptSegments(
  body: string,
  lexicon: LexiconEntry[] = [],
  defaultSpeaker = "Voss",
): ParsedScriptResult {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  let currentSpeaker = defaultSpeaker;
  let currentScene = "";
  const scenes: string[] = [];
  const rawBlocks: { speaker: string; sceneTag: string; text: string }[] = [];
  let buffer: string[] = [];

  const flushBuffer = () => {
    const joined = buffer.join(" ").replace(/\s+/g, " ").trim();
    buffer = [];
    if (!joined) return;
    rawBlocks.push({
      speaker: currentSpeaker,
      sceneTag: currentScene,
      text: joined,
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushBuffer();
      continue;
    }

    const sceneMatch = line.match(SCENE_TAG_RE);
    if (sceneMatch) {
      flushBuffer();
      currentScene = sceneMatch[1].trim();
      if (currentScene && !scenes.includes(currentScene)) scenes.push(currentScene);
      continue;
    }

    const speakerMatch = line.match(SPEAKER_LINE_RE);
    if (speakerMatch) {
      const inner = speakerMatch[1].trim();
      // Do not treat standalone pause markers like [0.6s] as speaker names
      if (!/^\d+(?:[.,]\d+)?\s*(?:ms|s)$/i.test(inner)) {
        flushBuffer();
        currentSpeaker = inner;
        continue;
      }
    }

    buffer.push(line);
  }
  flushBuffer();

  const segments: ParsedSegment[] = [];
  const speakerCounts: Record<string, { segments: number; words: number }> = {};
  let totalWords = 0;
  let totalSeconds = 0;

  for (let bIdx = 0; bIdx < rawBlocks.length; bIdx++) {
    const block = rawBlocks[bIdx];
    const nextBlock = rawBlocks[bIdx + 1];
    const defaultBlockEndPause = !nextBlock ? 800 : nextBlock.speaker === block.speaker ? 350 : 650;

    // Split block by explicit pause tokens [0.4s], [600ms], etc.
    PAUSE_TOKEN_RE.lastIndex = 0;
    let lastPos = 0;
    const pieces: { text: string; pauseAfterMs: number }[] = [];
    let pMatch: RegExpExecArray | null;

    while ((pMatch = PAUSE_TOKEN_RE.exec(block.text)) !== null) {
      const chunkText = block.text.slice(lastPos, pMatch.index).trim();
      const pauseMs = parsePauseToMs(pMatch[1], pMatch[2]);
      if (chunkText) {
        pieces.push({ text: chunkText, pauseAfterMs: pauseMs });
      } else if (pieces.length > 0) {
        pieces[pieces.length - 1].pauseAfterMs += pauseMs;
      }
      lastPos = pMatch.index + pMatch[0].length;
    }

    const tail = block.text.slice(lastPos).trim();
    if (tail) {
      pieces.push({ text: tail, pauseAfterMs: defaultBlockEndPause });
    }

    for (const piece of pieces) {
      const { subtitleText, ttsRawText } = resolveInlineDisambiguation(piece.text);
      const cleanSubtitle = subtitleText.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1").trim();
      const cleanTtsRaw = ttsRawText.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1").trim();
      const ttsText = applyPronunciationLexicon(cleanTtsRaw, lexicon).trim();
      if (!HAS_WORD_CHAR_RE.test(ttsText)) continue;

      const words = countWords(cleanSubtitle);
      // ~135 words/min ≈ 2.25 words/s + explicit pause
      const estSec = words / 2.25 + piece.pauseAfterMs / 1000;

      segments.push({
        index: segments.length,
        speaker: block.speaker,
        sceneTag: block.sceneTag,
        rawText: piece.text,
        subtitleText: cleanSubtitle,
        ttsText,
        pauseAfterMs: piece.pauseAfterMs,
        wordCount: words,
        estimatedSeconds: Number(estSec.toFixed(2)),
      });

      totalWords += words;
      totalSeconds += estSec;
      if (!speakerCounts[block.speaker]) {
        speakerCounts[block.speaker] = { segments: 0, words: 0 };
      }
      speakerCounts[block.speaker].segments += 1;
      speakerCounts[block.speaker].words += words;
    }
  }

  return {
    segments,
    wordCount: totalWords,
    estimatedSeconds: Math.round(totalSeconds),
    speakerCounts,
    scenes,
  };
}
