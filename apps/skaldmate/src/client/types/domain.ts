/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { AlpineInstance } from "@sleipnir/client";

export const WORKSHOP_STORAGE_KEY = "skaldmate_workshop_messages_v1";

export interface ModelOption {
  id: string;
  name: string;
  provider?: string;
  providerName?: string;
  type?: "text" | "image";
}

export interface ModelGroup {
  id: string;
  label: string;
  models: ModelOption[];
}

export interface TtsVoiceConfig {
  engine: "" | "browser" | "supertonic";
  voice: string;
  speed: number;
  pitch: number;
}

export interface TtsVoiceItem {
  id: string;
  name?: string;
  gender?: string;
}

export interface BrowserVoiceItem {
  uri: string;
  name: string;
  lang: string;
}

export interface PronunciationEntry {
  id: string;
  term: string;
  language: string;
  ipa: string;
  respelling: string;
  caseSensitive: boolean;
  scope: "global" | "session";
  scopeId?: string;
}

export interface PronunciationValidationResult {
  valid?: boolean;
  unknownPhonemes?: string[];
  message?: string;
  phonemeMapAvailable?: boolean;
}

export type ImageArchiveKind = "portrait" | "image" | "map";

export interface ImageArchiveEntry {
  fileName: string;
  kind: ImageArchiveKind;
  label?: string;
  prompt?: string;
  createdAt?: string;
}

export interface PersonaItem {
  id: string;
  name: string;
  role?: string;
  appearance?: string;
  traits?: string;
  background?: string;
  voiceGender?: string;
  ttsVoice?: TtsVoiceConfig;
  portraitFile?: string;
  gallery?: ImageArchiveEntry[];
  isDefault?: boolean;
}

export interface CharacterItem {
  id: string;
  name: string;
  role?: string;
  clan?: string;
  tags?: string[];
  inventory?: string[];
  appearance?: string;
  personality?: string;
  goals?: string;
  speechStyle?: string;
  greeting?: string;
  exampleDialogue?: string;
  relationships?: string;
  portraitPrompt?: string;
  voiceGender?: string;
  ttsVoice?: TtsVoiceConfig;
  modelId?: string;
  portraitFile?: string;
  gallery?: ImageArchiveEntry[];
  locationId?: string;
}

export interface LocationItem {
  id: string;
  name: string;
  parentId?: string;
  residentIds?: string[];
  connectedLocationIds?: string[];
  description?: string;
  atmosphere?: string;
  details?: string;
  openingMessage?: string;
  defaultSceneState?: string;
  imagePrompt?: string;
  imageFile?: string;
  mapPrompt?: string;
  mapFile?: string;
  gallery?: ImageArchiveEntry[];
}

export interface LocationTreeItem extends LocationItem {
  depth: number;
}

export interface GameMasterItem {
  id: string;
  name: string;
  style?: string;
  narrationFrequency?: "immer" | "dann_und_wann" | "nur_bei_aenderungen";
  systemPrompt?: string;
  voiceGender?: string;
  ttsVoice?: TtsVoiceConfig;
  modelId?: string;
  allowExtras?: boolean;
  allowLocations?: boolean;
}

export interface SceneTemplateItem {
  id: string;
  title: string;
  locationId: string;
  personaId?: string;
  characterIds?: string[];
  gameMasterId?: string;
  modelId?: string;
  imageModelId?: string;
  allowExtras?: boolean | null;
  allowLocations?: boolean | null;
  openingMessage?: string;
  storyTime?: string;
  sceneState?: string;
  inventory?: string[];
  gmNotes?: string;
}

export interface SessionMessage {
  id: string;
  kind: "user" | "narrator" | "character" | "image";
  speakerId?: string;
  speakerName: string;
  content: string;
  portraitFile?: string;
  imageFile?: string;
  imagePrompt?: string;
  createdAt?: string;
}

export interface SessionItem {
  id: string;
  title: string;
  locationId: string;
  personaId?: string;
  characterIds: string[];
  gameMasterId: string;
  modelId?: string;
  imageModelId?: string;
  allowExtras?: boolean | null;
  allowLocations?: boolean | null;
  storyTime?: string;
  sceneState?: string;
  inventory?: string[];
  variables?: Record<string, string>;
  gmNotes?: string;
  resolvedContext?: string;
  compressedSummary?: string;
  compressedUntilIndex?: number;
  messages: SessionMessage[];
  sessionLocations?: LocationItem[];
  sessionCharacters?: CharacterItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkshopMessage {
  role: "user" | "assistant";
  content: string;
  image?: string;
  toolsUsed?: string[];
}

export interface AudioExportMeta {
  available?: boolean;
  fileName?: string;
  contentType?: string;
  createdAt?: string;
}

export interface PersistChain<T> {
  using: (storage: Storage) => { as: (key: string) => T };
  as: (key: string) => T;
}

export interface SkaldAlpineInstance extends AlpineInstance {
  $persist: <T>(initial: T) => PersistChain<T>;
}

export interface SkaldAlpineMagics {
  $nextTick: (cb: () => void) => void;
  $watch: <T>(expr: string, cb: (value: T) => void) => void;
}

export interface DatasetEvent {
  currentTarget?: { dataset?: Record<string, string | undefined> } | null;
  stopPropagation?: () => void;
}

export type VoiceFormTarget =
  | {
    name?: string;
    voiceGender?: string;
    ttsVoice?: TtsVoiceConfig;
  }
  | null
  | undefined;

// Full Skaldmate Alpine Store contract (state + all module methods)
