/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerSafeHtmlDirective, registerThemeStore } from "@sleipnir/client";
import type { AlpineInstance } from "@sleipnir/client";

interface ModelOption {
  id: string;
  name: string;
  provider?: string;
  providerName?: string;
}

interface ModelGroup {
  id: string;
  label: string;
  models: ModelOption[];
}

interface EpisodeSummary {
  id: string;
  title?: string;
  [key: string]: unknown;
}

interface EpisodeDetail {
  id: string;
  rawMarkdown: string;
  meta?: EpisodeMeta;
}

interface EpisodeFigure {
  rolle?: string;
  stimme?: string;
  pitch?: number;
  tempo?: number;
  ton?: string;
}

interface EpisodeMeta {
  titel?: string;
  figuren?: Record<string, EpisodeFigure>;
  plot?: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

interface ParsedSegment {
  rawText?: string;
  speaker: string;
  [key: string]: unknown;
}

interface ParsedEpisode {
  segments: ParsedSegment[];
  wordCount: number;
  estimatedSeconds: number;
  speakerCounts?: Record<string, number>;
  scenes?: unknown[];
}

interface LexiconRow {
  id: string;
  pattern: string;
  replacement: string;
  caseSensitive: boolean;
  isRegex: boolean;
  note: string;
}

interface AiContextSnapshot {
  mode: "workshop" | "lektor";
  hasSel: boolean;
  selStart: number;
  selEnd: number;
  originalSelection: string;
  bodyStart: number;
  originalBody: string;
}

interface AiMessage {
  role: "user" | "assistant";
  content: string;
  contextSnapshot?: AiContextSnapshot;
}

interface ExportFileItem {
  fileName: string;
  size?: number;
}

interface MediaAssets {
  atmo: unknown[];
  loops: unknown[];
}

interface PersistChain<T> {
  using: (storage: Storage) => { as: (key: string) => T };
  as: (key: string) => T;
}

interface SchattenbildAlpineInstance extends AlpineInstance {
  $persist: <T>(initial: T) => PersistChain<T>;
}

interface SchattenbildStore {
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

const win = globalThis as unknown as {
  Alpine?: SchattenbildAlpineInstance;
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

document.addEventListener("alpine:init", () => {
  const Alpine = win.Alpine;
  if (!Alpine) return;

  registerThemeStore(Alpine);
  registerDialogSystem(Alpine);
  registerMateSwitcher(Alpine);
  registerSafeHtmlDirective(Alpine);

  Alpine.data("schattenbild", (): SchattenbildStore => {
    const store: SchattenbildStore & ThisType<SchattenbildStore> = {
      episodes: [],
      activeEpisodeId: Alpine.$persist("").using(sessionStorage).as("sb_episode_id_v1"),
      rawMarkdown: "",
      meta: {},
      parsed: { segments: [], wordCount: 0, estimatedSeconds: 0, speakerCounts: {}, scenes: [] },
      lexicon: [],
      lexiconVoice: "M1",
      voices: [],
      models: [],
      ttsAvailable: false,
      rightTab: Alpine.$persist("segments").using(sessionStorage).as("sb_right_tab_v1"),
      aiModelWorkshop: localStorage.getItem("sb_model_workshop_v1") || "",
      aiModelLektor: localStorage.getItem("sb_model_lektor_v1") || "",
      aiMessages: { workshop: [], lektor: [] },
      aiInput: { workshop: "", lektor: "" },
      aiLoading: false,
      lektorSelection: "",
      lastSelectionRange: { start: 0, end: 0 },
      renderLoading: false,
      renderPercent: 0,
      renderStatusLabel: "",
      exportsList: [],
      previewAudioUrl: "",
      previewVideoUrl: "",
      previewThumbnailUrl: "",
      thumbnailLoading: false,
      thumbnailSubline: "CYBERPUNK-NOIR HÖRSPIEL",
      mediaAssets: { atmo: [], loops: [] },
      dirty: false,
      saving: false,
      previewLoading: false,
      playingAudio: false,
      audioCtx: null,
      audioSource: null,
      parseTimer: null,
      error: "",

      async init() {
        await Promise.all([this.loadConfig(), this.loadLexicon(), this.loadEpisodes()]);
        if (this.episodes.length > 0) {
          const target = (this.activeEpisodeId && this.episodes.find((e) => e.id === this.activeEpisodeId)) ||
            this.episodes[0];
          await this.selectEpisode(target.id);
          if (this.rightTab === "render") {
            void this.refreshExportsAndMedia();
          }
        }
      },

      get wordCountLabel(): string {
        const words = this.parsed?.wordCount || 0;
        const secs = this.parsed?.estimatedSeconds || 0;
        const mins = Math.floor(secs / 60);
        const rem = String(secs % 60).padStart(2, "0");
        return `${words} Wörter · ~${mins}:${rem} min`;
      },

      get metaFiguresList() {
        return Object.entries(this.meta?.figuren || {}).map(([name, prof]) => ({ name, ...(prof || {}) }));
      },

      get metaPlotList() {
        return Object.entries(this.meta?.plot || {}).map(([key, akt]) => ({ key, ...(akt || {}) }));
      },

      formatKb(bytes: number | string): string {
        return `${Math.max(1, Math.round((Number(bytes) || 0) / 1024))} KB`;
      },

      exportDownloadUrl(fileName: string): string {
        return `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${encodeURIComponent(fileName)}?download=1`;
      },

      openRenderTab() {
        this.rightTab = "render";
        void this.refreshExportsAndMedia();
      },

      async loadConfig() {
        try {
          const res = await fetch("./api/config");
          if (!res.ok) return;
          const data = (await res.json()) as {
            ttsAvailable?: boolean;
            voices?: unknown[];
            models?: ModelOption[];
          };
          this.ttsAvailable = Boolean(data.ttsAvailable);
          this.voices = Array.isArray(data.voices) ? data.voices : [];
          this.models = Array.isArray(data.models) ? data.models : [];
          if (!this.aiModelWorkshop && this.models.length > 0) {
            this.aiModelWorkshop = this.models[0].id;
          }
          if (!this.aiModelLektor && this.models.length > 0) {
            this.aiModelLektor = this.models[0].id;
          }
        } catch {
          this.ttsAvailable = false;
        }
      },

      get activeAiMode(): "workshop" | "lektor" {
        return this.rightTab === "lektor" ? "lektor" : "workshop";
      },

      get modelGroups(): ModelGroup[] {
        const groups = new Map<string, ModelGroup>();
        for (const m of this.models || []) {
          const key = m.provider || "default";
          let group = groups.get(key);
          if (!group) {
            group = { id: key, label: m.providerName || key, models: [] };
            groups.set(key, group);
          }
          group.models.push(m);
        }
        return Array.from(groups.values());
      },

      get editorLineNumbers(): string {
        const count = String(this.rawMarkdown || "").split("\n").length;
        const lines: number[] = [];
        for (let i = 1; i <= count; i++) lines.push(i);
        return lines.join("\n");
      },

      syncEditorScroll(e: Event) {
        const gutter = document.getElementById("sb-editor-gutter");
        const target = e?.target as HTMLElement | null;
        if (gutter && target) {
          gutter.scrollTop = target.scrollTop;
        }
      },

      get activeAiModelId(): string {
        return this.activeAiMode === "lektor" ? this.aiModelLektor : this.aiModelWorkshop;
      },

      get activeAiMessages(): AiMessage[] {
        return this.aiMessages[this.activeAiMode] || [];
      },

      get aiInputDraft(): string {
        return this.aiInput[this.activeAiMode] || "";
      },

      set aiInputDraft(val: string) {
        this.aiInput[this.activeAiMode] = val;
      },

      setAiModel(modelId: string) {
        if (this.activeAiMode === "lektor") {
          this.aiModelLektor = modelId;
          localStorage.setItem("sb_model_lektor_v1", modelId);
        } else {
          this.aiModelWorkshop = modelId;
          localStorage.setItem("sb_model_workshop_v1", modelId);
        }
      },

      clearAiChat() {
        this.aiMessages[this.activeAiMode] = [];
      },

      async loadEpisodes() {
        const res = await fetch("./api/episodes");
        if (!res.ok) return;
        const data = (await res.json()) as { episodes?: EpisodeSummary[] };
        this.episodes = data.episodes || [];
      },

      async selectEpisode(id: string) {
        if (!id) return;
        const res = await fetch(`./api/episodes/${encodeURIComponent(id)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { episode: EpisodeDetail; parsed?: ParsedEpisode };
        this.activeEpisodeId = data.episode.id;
        this.rawMarkdown = data.episode.rawMarkdown;
        this.meta = data.episode.meta || {};
        this.parsed = data.parsed || { segments: [], wordCount: 0, estimatedSeconds: 0 };
        this.dirty = false;
        this.previewAudioUrl = "";
        this.previewVideoUrl = "";
        await this.refreshExportsAndMedia();
      },

      async createNewEpisode() {
        const title = globalThis.prompt("Titel der neuen Episode:", "Akte Voss #02 – Neue Spur");
        if (!title || !title.trim()) return;
        const template = `---
titel: "${title.trim()}"
serie: "Akte Voss"
status: "entwurf"
ziel_dauer_min: 12
figuren:
  Voss:
    rolle: "protagonist"
    stimme: "M2"
    pitch: -0.4
    tempo: 0.98
    ton: "trocken, lakonisch (Ich-Erzähler)"
  Lumen:
    rolle: "nebenfigur"
    stimme: "F2"
    pitch: 0.2
    tempo: 1.02
    ton: "schlagfertig, präzise"
plot:
  akt_1_hook:
    ort: ""
    inhalt: ""
  akt_2_zuspitzung:
    ort: ""
    inhalt: ""
  akt_3_pointe:
    ort: ""
    inhalt: ""
---

[Szene: Auftakt]

[Voss]
Hier beginnt die neue Geschichte. [0.5s]
`;
        const res = await fetch("./api/episodes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rawMarkdown: template }),
        });
        if (!res.ok) {
          this.error = "Konnte neue Episode nicht anlegen.";
          return;
        }
        const data = (await res.json()) as { episode: { id: string } };
        await this.loadEpisodes();
        await this.selectEpisode(data.episode.id);
      },

      onEditorInput() {
        this.dirty = true;
        if (this.parseTimer !== null) clearTimeout(this.parseTimer);
        this.parseTimer = setTimeout(() => {
          this.parseTimer = null;
          void this.refreshLiveParse();
        }, 280);
      },

      async refreshLiveParse() {
        try {
          const res = await fetch("./api/parse", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rawMarkdown: this.rawMarkdown }),
          });
          if (!res.ok) return;
          const data = (await res.json()) as { meta?: EpisodeMeta; parsed?: ParsedEpisode };
          this.meta = data.meta || {};
          this.parsed = data.parsed || { segments: [], wordCount: 0, estimatedSeconds: 0 };
        } catch {
          // ignore transient parse errors while typing
        }
      },

      async saveEpisode() {
        if (!this.activeEpisodeId || this.saving) return;
        this.saving = true;
        this.error = "";
        try {
          const res = await fetch("./api/episodes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: this.activeEpisodeId, rawMarkdown: this.rawMarkdown }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
            episode?: EpisodeDetail;
            parsed?: ParsedEpisode;
          };
          if (!res.ok || !data.episode) throw new Error(data.error || "Speichern fehlgeschlagen");
          this.rawMarkdown = data.episode.rawMarkdown;
          this.meta = data.episode.meta || {};
          this.parsed = data.parsed || this.parsed;
          this.dirty = false;
          await this.loadEpisodes();
        } catch (err) {
          this.error = err instanceof Error ? err.message : "Speichern fehlgeschlagen";
        } finally {
          this.saving = false;
        }
      },

      handleEditorKeydown(event: KeyboardEvent) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
          event.preventDefault();
          void this.saveEpisode();
          return;
        }
        if ((event.ctrlKey || event.metaKey) && event.altKey && event.key.toLowerCase() === "p") {
          event.preventDefault();
          this.previewSelection();
          return;
        }
        if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "l") {
          event.preventDefault();
          this.sendSelectionToLektor();
        }
      },

      captureEditorSelection(): string {
        const el = document.getElementById("sb-editor") as HTMLTextAreaElement | null;
        if (!el) return "";
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        if (end > start) {
          this.lastSelectionRange = { start, end };
          return this.rawMarkdown.slice(start, end);
        }
        const before = this.rawMarkdown.lastIndexOf("\n", start - 1) + 1;
        const afterRaw = this.rawMarkdown.indexOf("\n", start);
        const after = afterRaw === -1 ? this.rawMarkdown.length : afterRaw;
        this.lastSelectionRange = { start: before, end: after };
        return this.rawMarkdown.slice(before, after);
      },

      sendSelectionToLektor() {
        const snippet = this.captureEditorSelection();
        if (snippet.trim()) {
          this.lektorSelection = snippet.trim();
        }
        this.rightTab = "lektor";
        setTimeout(() => {
          const inp = document.getElementById("sb-ai-input");
          if (inp) inp.focus();
        }, 30);
      },

      autoResizeAiInput(el: HTMLTextAreaElement | null) {
        if (!el) return;
        el.style.height = "auto";
        el.style.height = Math.min(el.scrollHeight, 144) + "px";
      },

      handleAiKeydown(event: KeyboardEvent) {
        if (event && event.key === "Enter" && !event.shiftKey && !event.isComposing) {
          event.preventDefault();
          void this.sendAiPrompt();
        }
      },

      sendAiQuick(text: string) {
        this.aiInput[this.activeAiMode] = text;
        void this.sendAiPrompt();
      },

      async sendAiPrompt() {
        const mode = this.activeAiMode;
        const text = String(this.aiInput[mode] || "").trim();
        if (!text || this.aiLoading) return;
        const selStart = this.lastSelectionRange?.start ?? 0;
        const selEnd = this.lastSelectionRange?.end ?? 0;
        const hasSel = selEnd > selStart && selEnd <= this.rawMarkdown.length;
        const fmMatch = this.rawMarkdown.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
        const bodyStart = fmMatch ? fmMatch[0].length : 0;
        const contextSnapshot: AiContextSnapshot = {
          mode,
          hasSel,
          selStart,
          selEnd,
          originalSelection: hasSel ? this.rawMarkdown.slice(selStart, selEnd) : "",
          bodyStart,
          originalBody: this.rawMarkdown.slice(bodyStart).trim(),
        };
        this.aiInput[mode] = "";
        const aiInputEl = document.getElementById("sb-ai-input");
        if (aiInputEl) aiInputEl.style.height = "auto";
        this.aiMessages[mode].push({ role: "user", content: text });
        this.aiLoading = true;
        this.error = "";
        try {
          const res = await fetch("./api/ai/assist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode,
              modelId: this.activeAiModelId,
              rawMarkdown: this.rawMarkdown,
              selection: mode === "lektor" ? this.lektorSelection : "",
              messages: this.aiMessages[mode].map((m) => ({ role: m.role, content: m.content })),
            }),
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string; reply?: string };
          if (!res.ok) throw new Error(data.error || `KI-Fehler (${res.status})`);
          this.aiMessages[mode].push({
            role: "assistant",
            content: data.reply || "",
            contextSnapshot,
          });
        } catch (err) {
          this.error = err instanceof Error ? err.message : "KI-Anfrage fehlgeschlagen";
        } finally {
          this.aiLoading = false;
        }
      },

      async copyAiReply(content: string) {
        try {
          await navigator.clipboard.writeText(String(content || ""));
        } catch {
          this.error = "Konnte Antwort nicht kopieren.";
        }
      },

      applyAiSnippetToEditor(msgOrContent: string | Partial<AiMessage>) {
        const msg = typeof msgOrContent === "string" ? { content: msgOrContent } : (msgOrContent || {});
        const raw = String(msg.content || "");
        const codeMatch = raw.match(/```(?:markdown|md|yaml)?\r?\n([\s\S]*?)```/i);
        const snippet = (codeMatch ? codeMatch[1] : raw).trim();
        if (!snippet) return;

        const ctx = msg.contextSnapshot;
        if (snippet.startsWith("---\n") || snippet.startsWith("---\r\n")) {
          this.rawMarkdown = `${snippet}\n`;
          this.onEditorInput();
          return;
        }

        if (ctx?.hasSel && ctx.originalSelection) {
          if (this.rawMarkdown.slice(ctx.selStart, ctx.selEnd) === ctx.originalSelection) {
            this.rawMarkdown = `${this.rawMarkdown.slice(0, ctx.selStart)}${snippet}${this.rawMarkdown.slice(ctx.selEnd)}`;
            this.onEditorInput();
            return;
          }
          const foundIdx = this.rawMarkdown.indexOf(ctx.originalSelection);
          if (foundIdx !== -1) {
            this.rawMarkdown = `${this.rawMarkdown.slice(0, foundIdx)}${snippet}${this.rawMarkdown.slice(foundIdx + ctx.originalSelection.length)}`;
            this.onEditorInput();
            return;
          }
        }

        const { start, end } = this.lastSelectionRange;
        if (end > start && end <= this.rawMarkdown.length) {
          this.rawMarkdown = `${this.rawMarkdown.slice(0, start)}${snippet}${this.rawMarkdown.slice(end)}`;
          this.onEditorInput();
          return;
        }

        const normHead = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 40);
        const overlapsStart = Boolean(
          ctx?.originalBody && normHead(ctx.originalBody) && normHead(snippet) === normHead(ctx.originalBody),
        );
        if (ctx && (ctx.mode === "lektor" || overlapsStart)) {
          const fmMatch = this.rawMarkdown.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
          const frontmatter = fmMatch ? `${fmMatch[0].trimEnd()}\n\n` : "";
          this.rawMarkdown = `${frontmatter}${snippet}\n`;
          this.onEditorInput();
          return;
        }

        this.rawMarkdown = `${this.rawMarkdown.trimEnd()}\n\n${snippet}\n`;
        this.onEditorInput();
      },

      voiceForSpeaker(speaker: string): string {
        const fig = this.meta?.figuren?.[speaker];
        return fig?.stimme || "M1";
      },

      getOrUnlockAudioCtx(): AudioContext | null {
        const AudioCtx = win.AudioContext || win.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!this.audioCtx) this.audioCtx = new AudioCtx();
        if (this.audioCtx.state === "suspended") {
          this.audioCtx.resume().catch(() => {});
        }
        return this.audioCtx;
      },

      stopAudio() {
        if (this.audioSource) {
          try {
            this.audioSource.onended = null;
            this.audioSource.stop();
            this.audioSource.disconnect();
          } catch {
            // ignore
          }
          this.audioSource = null;
        }
        this.playingAudio = false;
      },

      async playTtsPreview(text: string, voice: string, applyLexicon = true) {
        const ctx = this.getOrUnlockAudioCtx();
        if (!ctx) {
          this.error = "Web Audio API nicht verfügbar.";
          return;
        }
        this.stopAudio();
        this.previewLoading = true;
        this.error = "";
        try {
          const res = await fetch("./api/tts/preview", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, voice, applyLexicon }),
          });
          if (!res.ok) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(data.error || `TTS-Fehler (${res.status})`);
          }
          const buf = await res.arrayBuffer();
          const audioBuf = await ctx.decodeAudioData(buf);
          if (ctx.state === "suspended") await ctx.resume();
          const source = ctx.createBufferSource();
          source.buffer = audioBuf;
          source.connect(ctx.destination);
          this.audioSource = source;
          this.playingAudio = true;
          source.onended = () => {
            if (this.audioSource === source) this.audioSource = null;
            this.playingAudio = false;
          };
          source.start(0);
        } catch (err) {
          this.error = err instanceof Error ? err.message : "Vorschau fehlgeschlagen";
        } finally {
          this.previewLoading = false;
        }
      },

      previewSegment(seg: ParsedSegment) {
        if (!seg?.rawText) return;
        void this.playTtsPreview(seg.rawText, this.voiceForSpeaker(seg.speaker));
      },

      previewSelection() {
        const el = document.getElementById("sb-editor") as HTMLTextAreaElement | null;
        if (!el) return;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        let snippet = "";
        if (end > start) {
          snippet = this.rawMarkdown.slice(start, end);
        } else {
          const before = this.rawMarkdown.lastIndexOf("\n", start - 1) + 1;
          const afterRaw = this.rawMarkdown.indexOf("\n", start);
          const after = afterRaw === -1 ? this.rawMarkdown.length : afterRaw;
          snippet = this.rawMarkdown.slice(before, after);
        }
        // Infer active speaker above cursor
        const prefix = this.rawMarkdown.slice(0, start);
        const speakerMatches = [...prefix.matchAll(/^\[([^\[\]\n]+)\]$/gm)];
        let speaker = "Voss";
        for (let i = speakerMatches.length - 1; i >= 0; i--) {
          const tag = speakerMatches[i][1].trim();
          if (!/^Szene:/i.test(tag) && !/^\d+(?:[.,]\d+)?\s*(?:ms|s)$/i.test(tag)) {
            speaker = tag;
            break;
          }
        }
        if (!snippet.trim()) return;
        void this.playTtsPreview(snippet, this.voiceForSpeaker(speaker));
      },

      async loadLexicon() {
        const res = await fetch("./api/lexicon");
        if (!res.ok) return;
        const data = (await res.json()) as { entries?: LexiconRow[] };
        this.lexicon = Array.isArray(data.entries) ? data.entries : [];
      },

      addLexiconRow() {
        this.lexicon.push({
          id: `lex-${Date.now()}`,
          pattern: "",
          replacement: "",
          caseSensitive: false,
          isRegex: false,
          note: "",
        });
      },

      previewLexiconRow(row: LexiconRow) {
        const spoken = String(row?.replacement || row?.pattern || "").trim();
        if (!spoken) return;
        void this.playTtsPreview(spoken, this.lexiconVoice || "M1", false);
      },

      removeLexiconRow(idx: number) {
        this.lexicon.splice(idx, 1);
      },

      async saveLexiconList() {
        this.error = "";
        try {
          const res = await fetch("./api/lexicon", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ entries: this.lexicon }),
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string; entries?: LexiconRow[] };
          if (!res.ok) throw new Error(data.error || "Lexikon konnte nicht gespeichert werden");
          this.lexicon = data.entries || [];
          await this.refreshLiveParse();
        } catch (err) {
          this.error = err instanceof Error ? err.message : "Lexikon-Fehler";
        }
      },

      async refreshExportsAndMedia() {
        if (!this.activeEpisodeId) return;
        try {
          const [expRes, medRes] = await Promise.all([
            fetch(`./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports`),
            fetch("./api/media"),
          ]);
          if (expRes.ok) {
            const expData = (await expRes.json()) as { files?: ExportFileItem[] };
            this.exportsList = expData.files || [];
            const latestAudio = this.exportsList.find((f) => f.fileName === "full-audio.mp3" || f.fileName === "preview-2m.mp3") ||
              this.exportsList.find((f) => f.fileName.endsWith(".mp3") || f.fileName.endsWith(".wav"));
            if (latestAudio) {
              this.previewAudioUrl = `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${
                encodeURIComponent(latestAudio.fileName)
              }?v=${Date.now()}`;
            }
            const latestVideo = this.exportsList.find(
              (f) => f.fileName === "full-video.mp4" || f.fileName === "preview-2m.mp4",
            );
            if (latestVideo) {
              this.previewVideoUrl = `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${
                encodeURIComponent(latestVideo.fileName)
              }?v=${Date.now()}`;
            }
            const thumbFile = this.exportsList.find((f) => f.fileName === "thumbnail.jpg");
            this.previewThumbnailUrl = thumbFile
              ? `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/thumbnail.jpg?v=${Date.now()}`
              : "";
          }
          if (medRes.ok) {
            this.mediaAssets = (await medRes.json()) as MediaAssets;
          }
        } catch {
          // ignore transient refresh errors
        }
      },

      async startRender(mode: string) {
        if (!this.activeEpisodeId || this.renderLoading) return;
        if (this.dirty) await this.saveEpisode();
        this.renderLoading = true;
        this.renderPercent = 0;
        this.renderStatusLabel = "Starte Synthese...";
        this.error = "";
        try {
          const res = await fetch(`./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/render`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode }),
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string; jobId?: string };
          if (!res.ok || !data.jobId) throw new Error(data.error || "Render-Start fehlgeschlagen");
          const jobId = data.jobId;

          while (true) {
            await new Promise((r) => setTimeout(r, 600));
            const stRes = await fetch(
              `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/render/${encodeURIComponent(jobId)}`,
            );
            const st = (await stRes.json().catch(() => ({}))) as {
              error?: string;
              percent?: number;
              phase?: string;
              status?: string;
              durationSec?: number;
              audioFile?: string;
              videoFile?: string;
              doneSegments?: number;
              totalSegments?: number;
              videoProgress?: {
                percent?: number;
                etaSec?: number;
                outTimeSec?: number;
                totalSec?: number;
                speed?: string;
              };
            };
            if (!stRes.ok) throw new Error(st.error || "Status-Fehler");
            this.renderPercent = Number(st.percent || 0);
            if (st.phase === "mixing") {
              this.renderPercent = 94;
              this.renderStatusLabel = "Mische Audio & baue SRT/ASS...";
            } else if (st.phase === "video") {
              const vp = st.videoProgress;
              if (vp && typeof vp.percent === "number") {
                this.renderPercent = Math.min(99, Math.max(1, vp.percent));
                const etaText = typeof vp.etaSec === "number" ? ` · Rest ~${vp.etaSec}s` : "";
                this.renderStatusLabel = `Rendere 1080p MP4: ${vp.percent}% (${
                  Math.round(vp.outTimeSec ?? 0)
                }/${vp.totalSec}s · ${vp.speed}${etaText})`;
              } else {
                this.renderPercent = 97;
                this.renderStatusLabel = "Rendere 1080p MP4 mit Untertiteln...";
              }
            } else if (st.phase === "done") {
              this.renderPercent = 100;
              this.renderStatusLabel = `Fertig (${st.durationSec}s)!`;
              await this.refreshExportsAndMedia();
              if (st.audioFile) {
                this.previewAudioUrl = `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${
                  encodeURIComponent(st.audioFile)
                }?v=${Date.now()}`;
              }
              if (st.videoFile) {
                this.previewVideoUrl = `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${
                  encodeURIComponent(st.videoFile)
                }?v=${Date.now()}`;
              }
              break;
            } else if (st.status === "error") {
              throw new Error(st.error || "Render fehlgeschlagen");
            } else {
              this.renderStatusLabel = `Synthetisiere ${st.doneSegments || 0} / ${st.totalSegments || 0} Segmente`;
            }
          }
        } catch (err) {
          this.error = err instanceof Error ? err.message : "Render-Fehler";
        } finally {
          this.renderLoading = false;
        }
      },

      async uploadMediaAsset(kind: string, event: Event) {
        const target = event?.target as HTMLInputElement | null;
        const file = target?.files?.[0];
        if (!file) return;
        this.error = "";
        try {
          const fd = new FormData();
          fd.append("file", file);
          const res = await fetch(`./api/media/${kind}`, { method: "POST", body: fd });
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) throw new Error(data.error || "Upload fehlgeschlagen");
          await this.refreshExportsAndMedia();
        } catch (err) {
          this.error = err instanceof Error ? err.message : "Upload-Fehler";
        } finally {
          if (target) target.value = "";
        }
      },

      async deleteExportFile(fileName: string) {
        if (!this.activeEpisodeId || !fileName) return;
        if (!confirm(`Export-Datei "${fileName}" wirklich löschen?`)) return;
        this.error = "";
        try {
          const res = await fetch(
            `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${encodeURIComponent(fileName)}`,
            { method: "DELETE" },
          );
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) throw new Error(data.error || "Löschen fehlgeschlagen");
          if (this.previewAudioUrl.includes(`/${encodeURIComponent(fileName)}`)) this.previewAudioUrl = "";
          if (this.previewVideoUrl.includes(`/${encodeURIComponent(fileName)}`)) this.previewVideoUrl = "";
          if (fileName === "thumbnail.jpg") this.previewThumbnailUrl = "";
          await this.refreshExportsAndMedia();
        } catch (err) {
          this.error = err instanceof Error ? err.message : "Lösch-Fehler";
        }
      },

      async deleteMediaAsset(kind: string, fileName: string) {
        if (!fileName) return;
        if (!confirm(`Datei "${fileName}" wirklich löschen?`)) return;
        this.error = "";
        try {
          const res = await fetch(`./api/media/${kind}/${encodeURIComponent(fileName)}`, { method: "DELETE" });
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) throw new Error(data.error || "Löschen fehlgeschlagen");
          await this.refreshExportsAndMedia();
        } catch (err) {
          this.error = err instanceof Error ? err.message : "Lösch-Fehler";
        }
      },

      async renderThumbnailFromFile(event: Event) {
        const target = event?.target as HTMLInputElement | null;
        const file = target?.files?.[0];
        if (!file || !this.activeEpisodeId || this.thumbnailLoading) return;
        if (this.dirty) await this.saveEpisode();
        this.thumbnailLoading = true;
        this.error = "";
        try {
          const fd = new FormData();
          fd.append("file", file);
          fd.append("subline", this.thumbnailSubline || "");
          const res = await fetch(`./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/thumbnail`, {
            method: "POST",
            body: fd,
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) throw new Error(data.error || "Thumbnail-Render fehlgeschlagen");
          await this.refreshExportsAndMedia();
        } catch (err) {
          this.error = err instanceof Error ? err.message : "Thumbnail-Fehler";
        } finally {
          this.thumbnailLoading = false;
          if (target) target.value = "";
        }
      },
    };
    return store;
  });
});
