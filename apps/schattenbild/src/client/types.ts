/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { AlpineInstance } from "@sleipnir/client";

export interface ModelOption {
  id: string;
  name: string;
  provider?: string;
  providerName?: string;
}

export interface ModelGroup {
  id: string;
  label: string;
  models: ModelOption[];
}

export interface EpisodeSummary {
  id: string;
  title?: string;
  [key: string]: unknown;
}

export interface EpisodeDetail {
  id: string;
  rawMarkdown: string;
  meta?: EpisodeMeta;
}

export interface EpisodeFigure {
  rolle?: string;
  stimme?: string;
  pitch?: number;
  tempo?: number;
  ton?: string;
}

export interface EpisodeMeta {
  titel?: string;
  figuren?: Record<string, EpisodeFigure>;
  plot?: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

export interface ParsedSegment {
  rawText?: string;
  speaker: string;
  [key: string]: unknown;
}

export interface ParsedEpisode {
  segments: ParsedSegment[];
  wordCount: number;
  estimatedSeconds: number;
  speakerCounts?: Record<string, number>;
  scenes?: unknown[];
}

export interface LexiconRow {
  id: string;
  pattern: string;
  replacement: string;
  caseSensitive: boolean;
  isRegex: boolean;
  note: string;
}

export interface AiContextSnapshot {
  mode: "workshop" | "lektor";
  hasSel: boolean;
  selStart: number;
  selEnd: number;
  originalSelection: string;
  bodyStart: number;
  originalBody: string;
}

export interface AiMessage {
  role: "user" | "assistant";
  content: string;
  contextSnapshot?: AiContextSnapshot;
}

export interface ExportFileItem {
  fileName: string;
  size?: number;
}

export interface MediaAssets {
  atmo: unknown[];
  loops: unknown[];
}

export interface PersistChain<T> {
  using: (storage: Storage) => { as: (key: string) => T };
  as: (key: string) => T;
}

export interface SchattenbildAlpineInstance extends AlpineInstance {
  $persist: <T>(initial: T) => PersistChain<T>;
}

export interface SchattenbildStore {
  episodes: EpisodeSummary[];
  activeEpisodeId: string;
  rawMarkdown: string;
  meta: EpisodeMeta;
  parsed: ParsedEpisode;
  lexicon: LexiconRow[];
  lexiconVoice: string;
  voices: unknown[];
  models: ModelOption[];
  ttsAvailable: boolean;
  rightTab: string;
  aiModelWorkshop: string;
  aiModelLektor: string;
  aiMessages: { workshop: AiMessage[]; lektor: AiMessage[] };
  aiInput: { workshop: string; lektor: string };
  aiLoading: boolean;
  lektorSelection: string;
  lastSelectionRange: { start: number; end: number };
  renderLoading: boolean;
  renderPercent: number;
  renderStatusLabel: string;
  exportsList: ExportFileItem[];
  previewAudioUrl: string;
  previewVideoUrl: string;
  previewThumbnailUrl: string;
  thumbnailLoading: boolean;
  thumbnailSubline: string;
  mediaAssets: MediaAssets;
  dirty: boolean;
  saving: boolean;
  previewLoading: boolean;
  playingAudio: boolean;
  audioCtx: AudioContext | null;
  audioSource: AudioBufferSourceNode | null;
  parseTimer: ReturnType<typeof setTimeout> | null;
  error: string;

  init(): Promise<void>;
  readonly wordCountLabel: string;
  readonly metaFiguresList: ({ name: string } & EpisodeFigure)[];
  readonly metaPlotList: ({ key: string } & Record<string, unknown>)[];
  formatKb(bytes: number | string): string;
  exportDownloadUrl(fileName: string): string;
  openRenderTab(): void;
  loadConfig(): Promise<void>;
  readonly activeAiMode: "workshop" | "lektor";
  readonly modelGroups: ModelGroup[];
  readonly editorLineNumbers: string;
  syncEditorScroll(e: Event): void;
  readonly activeAiModelId: string;
  readonly activeAiMessages: AiMessage[];
  aiInputDraft: string;
  setAiModel(modelId: string): void;
  clearAiChat(): void;
  loadEpisodes(): Promise<void>;
  selectEpisode(id: string): Promise<void>;
  createNewEpisode(): Promise<void>;
  onEditorInput(): void;
  refreshLiveParse(): Promise<void>;
  saveEpisode(): Promise<void>;
  handleEditorKeydown(event: KeyboardEvent): void;
  captureEditorSelection(): string;
  sendSelectionToLektor(): void;
  autoResizeAiInput(el: HTMLTextAreaElement | null): void;
  handleAiKeydown(event: KeyboardEvent): void;
  sendAiQuick(text: string): void;
  sendAiPrompt(): Promise<void>;
  copyAiReply(content: string): Promise<void>;
  applyAiSnippetToEditor(msgOrContent: string | Partial<AiMessage>): void;
  voiceForSpeaker(speaker: string): string;
  getOrUnlockAudioCtx(): AudioContext | null;
  stopAudio(): void;
  playTtsPreview(text: string, voice: string, applyLexicon?: boolean): Promise<void>;
  previewSegment(seg: ParsedSegment): void;
  previewSelection(): void;
  loadLexicon(): Promise<void>;
  addLexiconRow(): void;
  previewLexiconRow(row: LexiconRow): void;
  removeLexiconRow(idx: number): void;
  saveLexiconList(): Promise<void>;
  refreshExportsAndMedia(): Promise<void>;
  startRender(mode: string): Promise<void>;
  uploadMediaAsset(kind: string, event: Event): Promise<void>;
  deleteExportFile(fileName: string): Promise<void>;
  deleteMediaAsset(kind: string, fileName: string): Promise<void>;
  renderThumbnailFromFile(event: Event): Promise<void>;
}

/** Überträgt Methoden und Getter/Setter (Property Descriptors) verlustfrei auf das Zielobjekt. */
export function mergeDescriptors<T extends Record<string, unknown>>(
  target: T,
  ...sources: Record<string, unknown>[]
): T {
  for (const source of sources) {
    for (const key of Object.keys(source)) {
      const descriptor = Object.getOwnPropertyDescriptor(source, key);
      if (descriptor) {
        Object.defineProperty(target, key, descriptor);
      }
    }
  }
  return target;
}
