/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { AudioExportMeta, SessionMessage, SkaldStore } from "../types.ts";

/** Sprachausgabe-Steuerung (Play/Pause/Stop), Stimmvorschau und Session-Audio-Export. */
export function createTtsPlaybackAndExportMethods(): ThisType<SkaldStore> {
  return {
    stopSpeaking() {
      if (this.ttsAbortController) {
        try {
          this.ttsAbortController.abort();
        } catch {
          // ignore
        }
        this.ttsAbortController = null;
      }
      if (this.speechNextTimer !== null) {
        clearTimeout(this.speechNextTimer);
        this.speechNextTimer = null;
      }
      if (this.ttsAudioSource) {
        try {
          this.ttsAudioSource.onended = null;
          this.ttsAudioSource.stop();
          this.ttsAudioSource.disconnect();
        } catch {
          // ignore
        }
        this.ttsAudioSource = null;
      }
      if (this.ttsAudioResolve) {
        try {
          this.ttsAudioResolve();
        } catch {
          // ignore
        }
        this.ttsAudioResolve = null;
      }
      if (this.ttsAudioCtx) {
        try {
          this.ttsAudioCtx.close().catch(() => {});
        } catch {
          // ignore
        }
        this.ttsAudioCtx = null;
      }
      this.ttsAudioDeviceDirty = false;
      if (
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        (globalThis.speechSynthesis.speaking || globalThis.speechSynthesis.pending)
      ) {
        globalThis.speechSynthesis.cancel();
      }
      this.ttsPaused = false;
      this.ttsPlaybackActive = false;
      this.speakingMessageId = "";
    },

    async togglePauseSpeaking() {
      if (!this.speakingMessageId) return;
      if (this.ttsAudioCtx) {
        if (this.ttsPaused) {
          this.ttsPaused = false;
          await this.ttsAudioCtx.resume().catch(() => {});
        } else {
          this.ttsPaused = true;
          await this.ttsAudioCtx.suspend().catch(() => {});
        }
        return;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        if (this.ttsPaused) {
          this.ttsPaused = false;
          globalThis.speechSynthesis.resume();
        } else {
          this.ttsPaused = true;
          globalThis.speechSynthesis.pause();
        }
      }
    },

    isSceneStateMessage(msg: SessionMessage | null | undefined): boolean {
      return msg?.kind === "narrator" && String(msg.content || "").trimStart().startsWith("Szenenzustand:");
    },

    isSpeakableMessage(msg: SessionMessage | null | undefined): boolean {
      return Boolean(
        msg &&
          msg.kind !== "image" &&
          !this.isSceneStateMessage(msg) &&
          String(msg.content || "").trim(),
      );
    },

    findNextSpeakableMessage(afterMsgId: string): SessionMessage | null {
      const msgs = this.activeSession?.messages || [];
      const idx = msgs.findIndex((m) => m.id === afterMsgId);
      if (idx === -1) return null;
      for (let i = idx + 1; i < msgs.length; i++) {
        const candidate = msgs[i];
        if (this.isSpeakableMessage(candidate)) {
          return candidate;
        }
      }
      return null;
    },

    toggleSpeakMessage(msg: SessionMessage) {
      if (!msg?.id) return;
      if (this.speakingMessageId === msg.id) {
        this.stopSpeaking();
        return;
      }
      this.speakMessage(msg);
    },

    speakMessage(msg: SessionMessage) {
      if (!msg?.id || this.isSceneStateMessage(msg)) return;
      this.stopSpeaking();
      const rawText = String(msg.content || "").trim();
      if (!rawText) return;

      const gender = this.resolveMessageVoiceGender(msg);
      const cfg = this.resolveMessageTtsConfig(msg);
      this.headerHidden = false;
      if (cfg.engine === "supertonic") {
        this.speakingMessageId = msg.id;
        void this.speakViaLocalEngine(cfg.engine, rawText, gender, msg.id, msg, cfg.voice ? cfg : null);
        return;
      }

      const cleanText = this.splitTtsChunks(rawText, 200).join(" ");
      if (!cleanText) return;
      this.speakViaBrowser(cleanText, gender, cfg.voice, cfg.speed, cfg.pitch, msg.id);
    },

    previewTtsVoice(gender: "female" | "male") {
      this.stopSpeaking();
      const sample = gender === "female"
        ? "Hallo! So klinge ich als weibliche Stimme in deinen Szenen."
        : "Hallo! So klinge ich als männliche Stimme in deinen Szenen.";
      if (this.isLocalTtsEngine()) {
        void this.speakViaLocalEngine(this.ttsEngine, sample, gender);
        return;
      }
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const utter = new SpeechSynthesisUtterance(sample);
      utter.lang = "de-DE";
      const { voice, matchedGender } = this.pickGermanVoice(globalThis.speechSynthesis.getVoices(), gender);
      if (voice) {
        utter.voice = voice;
        if (voice.lang) utter.lang = voice.lang;
      }
      utter.rate = this.ttsRate || 1;
      if (!matchedGender) {
        utter.pitch = gender === "female" ? 1.12 : 0.86;
      }
      globalThis.speechSynthesis.speak(utter);
    },

    async refreshLatestAudioExport() {
      if (!this.activeSession?.id) {
        this.latestAudioExport = null;
        return;
      }
      try {
        const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/export-audio/latest?meta=1`);
        if (!res.ok) {
          this.latestAudioExport = null;
          return;
        }
        const data = (await res.json()) as AudioExportMeta;
        this.latestAudioExport = data?.available ? data : null;
      } catch {
        this.latestAudioExport = null;
      }
    },

    async exportSessionAudio() {
      if (!this.activeSession?.id || this.exportAudioLoading) return;
      const sessionId = this.activeSession.id;
      this.exportAudioLoading = true;
      this.exportAudioPercent = 0;
      this.exportAudioLabel = "Starte Audio-Synthese...";
      this.error = "";
      try {
        const startRes = await fetch(`./api/sessions/${encodeURIComponent(sessionId)}/export-audio`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ engine: "supertonic" }),
        });
        const startData = (await startRes.json().catch(() => ({}))) as {
          jobId?: string;
          totalChunks?: number;
          error?: string;
        };
        if (!startRes.ok || !startData.jobId) {
          throw new Error(startData.error || `Audio-Export fehlgeschlagen (${startRes.status})`);
        }
        const jobId = startData.jobId;
        this.exportAudioLabel = `Rendere 0 / ${startData.totalChunks || 0} Blöcke...`;

        while (true) {
          await new Promise((r) => setTimeout(r, 600));
          const statusRes = await fetch(
            `./api/sessions/${encodeURIComponent(sessionId)}/export-audio/${encodeURIComponent(jobId)}`,
          );
          const statusData = (await statusRes.json().catch(() => ({}))) as {
            percent?: number;
            phase?: string;
            status?: string;
            fileName?: string;
            doneChunks?: number;
            totalChunks?: number;
            error?: string;
          };
          if (!statusRes.ok) {
            throw new Error(statusData.error || `Status-Fehler (${statusRes.status})`);
          }
          this.exportAudioPercent = Number(statusData.percent || 0);
          if (statusData.phase === "encoding") {
            this.exportAudioPercent = 98;
            this.exportAudioLabel = "Encodiere MP3 mit ffmpeg...";
          } else if (statusData.phase === "done") {
            this.exportAudioPercent = 100;
            this.exportAudioLabel = "Download startet...";
            await this.refreshLatestAudioExport();
            const a = document.createElement("a");
            a.href = `./api/sessions/${encodeURIComponent(sessionId)}/export-audio/${encodeURIComponent(jobId)}/download`;
            a.download = statusData.fileName || `${sessionId}.mp3`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            break;
          } else if (statusData.status === "error") {
            throw new Error(statusData.error || "Audio-Export fehlgeschlagen");
          } else {
            this.exportAudioLabel = `Rendere ${statusData.doneChunks || 0} / ${statusData.totalChunks || 0} Blöcke (${this.exportAudioPercent}%)`;
          }
        }
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Audio-Export fehlgeschlagen";
      } finally {
        this.exportAudioLoading = false;
      }
    },
  };
}
