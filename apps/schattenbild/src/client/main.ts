/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerSafeHtmlDirective, registerThemeStore } from "@sleipnir/client";
import { createAiAssistantMethods } from "./ai-assistant.ts";
import { createEpisodeAndEditorMethods } from "./episodes-editor.ts";
import { createRenderAndMediaMethods } from "./render-media.ts";
import { createTtsAndLexiconMethods } from "./tts-lexicon.ts";
import { mergeDescriptors, type ModelOption, type SchattenbildAlpineInstance, type SchattenbildStore } from "./types.ts";

const win = globalThis as unknown as {
  Alpine?: SchattenbildAlpineInstance;
};

document.addEventListener("alpine:init", () => {
  const Alpine = win.Alpine;
  if (!Alpine) return;

  registerThemeStore(Alpine);
  registerDialogSystem(Alpine);
  registerMateSwitcher(Alpine);
  registerSafeHtmlDirective(Alpine);

  Alpine.data("schattenbild", (): SchattenbildStore => {
    const store: Partial<SchattenbildStore> & ThisType<SchattenbildStore> = {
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
    };
    return mergeDescriptors(
      store as unknown as Record<string, unknown>,
      createEpisodeAndEditorMethods(),
      createAiAssistantMethods(),
      createTtsAndLexiconMethods(),
      createRenderAndMediaMethods(),
    ) as unknown as SchattenbildStore;
  });
});
