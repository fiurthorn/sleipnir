/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { z } from "zod";

export const voiceGenderSchema = z.enum(["", "female", "male"]).default("");

export const ttsVoiceConfigSchema = z.object({
  engine: z.preprocess(
    (v) => (v === "piper" ? "" : v),
    z.enum(["", "browser", "supertonic"]).default(""),
  ),
  voice: z.string().default(""),
  speed: z.coerce.number().min(0.5).max(2.0).default(1.0),
  pitch: z.coerce.number().min(0.5).max(2.0).default(1.0),
});

export type TtsVoiceConfig = z.infer<typeof ttsVoiceConfigSchema>;

export const imageArchiveKindSchema = z.enum(["portrait", "image", "map"]);
export type ImageArchiveKind = z.infer<typeof imageArchiveKindSchema>;

export const imageArchiveEntrySchema = z.object({
  fileName: z.string().min(1),
  kind: imageArchiveKindSchema.default("portrait"),
  label: z.string().optional(),
  prompt: z.string().optional(),
  createdAt: z.string().optional(),
});

export type ImageArchiveEntry = z.infer<typeof imageArchiveEntrySchema>;

/**
 * Adds an image entry to a gallery array without duplicating fileName.
 */
export function appendGalleryEntry(
  gallery: ImageArchiveEntry[] | undefined,
  entry: ImageArchiveEntry,
): ImageArchiveEntry[] {
  const existing = gallery ?? [];
  const filtered = existing.filter((item) => item.fileName !== entry.fileName);
  return [{ ...entry, createdAt: entry.createdAt ?? new Date().toISOString() }, ...filtered];
}

export const personaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().default(""),
  appearance: z.string().default(""),
  traits: z.string().default(""),
  background: z.string().default(""),
  voiceGender: voiceGenderSchema,
  ttsVoice: ttsVoiceConfigSchema.optional(),
  portraitFile: z.string().optional(),
  gallery: z.array(imageArchiveEntrySchema).optional(),
  isDefault: z.boolean().default(false),
  updatedAt: z.string(),
});

export type Persona = z.infer<typeof personaSchema>;

export const characterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().default(""),
  clan: z.string().default(""),
  tags: z.array(z.string()).default([]),
  inventory: z.array(z.string()).default([]),
  appearance: z.string().default(""),
  personality: z.string().default(""),
  goals: z.string().default(""),
  speechStyle: z.string().default(""),
  greeting: z.string().default(""),
  exampleDialogue: z.string().default(""),
  relationships: z.string().default(""),
  portraitPrompt: z.string().default(""),
  voiceGender: voiceGenderSchema,
  ttsVoice: ttsVoiceConfigSchema.optional(),
  modelId: z.string().optional(),
  portraitFile: z.string().optional(),
  gallery: z.array(imageArchiveEntrySchema).optional(),
  updatedAt: z.string(),
});

export type Character = z.infer<typeof characterSchema>;

export const locationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  parentId: z.string().optional(),
  residentIds: z.array(z.string()).default([]),
  connectedLocationIds: z.array(z.string()).default([]),
  description: z.string().default(""),
  atmosphere: z.string().default(""),
  details: z.string().default(""),
  openingMessage: z.string().default(""),
  defaultSceneState: z.string().default(""),
  imagePrompt: z.string().default(""),
  imageFile: z.string().optional(),
  mapPrompt: z.string().default(""),
  mapFile: z.string().optional(),
  gallery: z.array(imageArchiveEntrySchema).optional(),
  updatedAt: z.string(),
});

export type Location = z.infer<typeof locationSchema>;

export const gameMasterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  style: z.string().default("neutral"),
  narrationFrequency: z.enum(["immer", "dann_und_wann", "nur_bei_aenderungen"]).default("dann_und_wann"),
  systemPrompt: z.string().default(""),
  voiceGender: voiceGenderSchema,
  ttsVoice: ttsVoiceConfigSchema.optional(),
  modelId: z.string().optional(),
  allowExtras: z.boolean().default(true),
  allowLocations: z.boolean().default(true),
  updatedAt: z.string(),
});

export type GameMaster = z.infer<typeof gameMasterSchema>;

export const sessionMessageSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["user", "character", "narrator", "image"]),
  speakerId: z.string().optional(),
  speakerName: z.string().min(1),
  portraitFile: z.string().optional(),
  content: z.string().default(""),
  imageFile: z.string().optional(),
  imagePrompt: z.string().optional(),
  createdAt: z.string(),
});

export type SessionMessage = z.infer<typeof sessionMessageSchema>;

export const sessionCharacterSchema = characterSchema.extend({
  locationId: z.string().optional(),
});

export type SessionCharacter = z.infer<typeof sessionCharacterSchema>;

export const sessionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  locationId: z.string().min(1),
  personaId: z.string().optional(),
  characterIds: z.array(z.string()).default([]),
  sessionCharacters: z.array(sessionCharacterSchema).default([]),
  sessionLocations: z.array(locationSchema).default([]),
  gameMasterId: z.string().min(1),
  modelId: z.string().optional(),
  imageModelId: z.string().optional(),
  allowExtras: z.boolean().optional(),
  allowLocations: z.boolean().optional(),
  storyTime: z.string().optional(),
  sceneState: z.string().default(""),
  inventory: z.array(z.string()).default([]),
  variables: z.record(z.string(), z.string()).default({}),
  gmNotes: z.string().default(""),
  resolvedContext: z.string().default(""),
  compressedSummary: z.string().default(""),
  compressedUntilIndex: z.number().int().nonnegative().default(0),
  messages: z.array(sessionMessageSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type StorySession = z.infer<typeof sessionSchema>;

export const sceneTemplateSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  locationId: z.string().min(1),
  personaId: z.string().optional(),
  characterIds: z.array(z.string()).default([]),
  gameMasterId: z.string().min(1).default("chronist"),
  modelId: z.string().optional(),
  imageModelId: z.string().optional(),
  allowExtras: z.boolean().optional(),
  allowLocations: z.boolean().optional(),
  openingMessage: z.string().default(""),
  storyTime: z.string().optional(),
  sceneState: z.string().default(""),
  inventory: z.array(z.string()).default([]),
  gmNotes: z.string().default(""),
  updatedAt: z.string(),
});

export type SceneTemplate = z.infer<typeof sceneTemplateSchema>;
