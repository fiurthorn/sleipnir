/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { z } from "zod";

export const episodeStatusSchema = z.enum(["entwurf", "lektorat", "audio-check", "fertig"]);
export type EpisodeStatus = z.infer<typeof episodeStatusSchema>;

export const figureProfileSchema = z.object({
  rolle: z.enum(["protagonist", "nebenfigur", "erzaehler"]).default("nebenfigur"),
  stimme: z.string().min(1).default("M1"),
  pitch: z.number().min(-6).max(6).default(0),
  tempo: z.number().min(0.6).max(1.5).default(1.0),
  ton: z.string().default(""),
});

export type FigureProfile = z.infer<typeof figureProfileSchema>;

export const plotActSchema = z.object({
  ort: z.string().default(""),
  inhalt: z.string().default(""),
});

export const episodeMetaSchema = z.object({
  titel: z.string().min(1),
  serie: z.string().default("Akte Voss"),
  status: episodeStatusSchema.default("entwurf"),
  ziel_dauer_min: z.number().min(1).max(60).default(12),
  atmo_audio: z.string().default(""),
  video_loops: z.array(z.string()).default([]),
  figuren: z.record(z.string(), figureProfileSchema).default({}),
  plot: z.object({
    akt_1_hook: plotActSchema.default({ ort: "", inhalt: "" }),
    akt_2_zuspitzung: plotActSchema.default({ ort: "", inhalt: "" }),
    akt_3_pointe: plotActSchema.default({ ort: "", inhalt: "" }),
  }).default({
    akt_1_hook: { ort: "", inhalt: "" },
    akt_2_zuspitzung: { ort: "", inhalt: "" },
    akt_3_pointe: { ort: "", inhalt: "" },
  }),
});

export type EpisodeMeta = z.infer<typeof episodeMetaSchema>;

export interface EpisodeSummary {
  id: string;
  titel: string;
  serie: string;
  status: EpisodeStatus;
  zielDauerMin: number;
  wordCount: number;
  estimatedSeconds: number;
  updatedAt: string;
}

export interface LexiconEntry {
  id: string;
  pattern: string;
  replacement: string;
  isRegex?: boolean;
  caseSensitive?: boolean;
  note?: string;
}

export interface ParsedSegment {
  index: number;
  speaker: string;
  sceneTag: string;
  rawText: string;
  subtitleText: string;
  ttsText: string;
  pauseAfterMs: number;
  wordCount: number;
  estimatedSeconds: number;
}

export interface ParsedScriptResult {
  segments: ParsedSegment[];
  wordCount: number;
  estimatedSeconds: number;
  speakerCounts: Record<string, { segments: number; words: number }>;
  scenes: string[];
}
