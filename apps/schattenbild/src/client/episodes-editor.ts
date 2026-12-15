/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { EpisodeDetail, EpisodeMeta, EpisodeSummary, ParsedEpisode, SchattenbildStore } from "./types.ts";

/** Episoden-Verwaltung, Editor-Steuerung und Live-Parsing. */
export function createEpisodeAndEditorMethods(): Record<string, unknown> & ThisType<SchattenbildStore> {
  return {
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
  };
}
