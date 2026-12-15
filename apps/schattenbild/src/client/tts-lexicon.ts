/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { LexiconRow, ParsedSegment, SchattenbildStore } from "./types.ts";

const win = globalThis as unknown as {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

/** AudioContext-Wiedergabe, Segment-/Auswahl-TTS-Vorschau und Aussprache-Lexikon. */
export function createTtsAndLexiconMethods(): Record<string, unknown> & ThisType<SchattenbildStore> {
  return {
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
  };
}
