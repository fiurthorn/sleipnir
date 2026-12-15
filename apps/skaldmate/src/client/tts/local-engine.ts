/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { SessionMessage, SkaldStore, TtsVoiceConfig } from "../types.ts";

/** AudioContext-Steuerung, Text-Chunking, Buffer-Cache und lokale Supertonic-Wiedergabe. */
export function createTtsLocalEngineMethods(): ThisType<SkaldStore> {
  return {
    unlockTtsAudioContext(): AudioContext | null {
      if (typeof window === "undefined") return null;
      const winAudio = window as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const AudioCtx = winAudio.AudioContext || winAudio.webkitAudioContext;
      if (!AudioCtx) return null;
      if (this.ttsAudioCtx && (this.ttsAudioDeviceDirty || this.ttsAudioCtx.state === "closed")) {
        try {
          this.ttsAudioCtx.close().catch(() => {});
        } catch {
          // ignore
        }
        this.ttsAudioCtx = null;
        this.ttsAudioDeviceDirty = false;
      }
      if (!this.ttsAudioCtx) {
        this.ttsAudioCtx = new AudioCtx();
      }
      if (this.ttsAudioCtx.state === "suspended") {
        this.ttsAudioCtx.resume().catch(() => {});
      }
      return this.ttsAudioCtx;
    },

    resetTtsAudioOutput() {
      this.stopSpeaking();
      if (this.ttsAudioCtx) {
        try {
          this.ttsAudioCtx.close().catch(() => {});
        } catch {
          // ignore
        }
        this.ttsAudioCtx = null;
      }
      this.ttsAudioDeviceDirty = false;
    },

    splitTtsChunks(text: string, maxWords = 40, maxChars = 240): string[] {
      const clean = String(text || "")
        .replace(/\{\{\s*(?:sl|gm)\s*:[\s\S]*?\}\}/gi, " ")
        .replace(/(?<!\[)\[[^\[\]\n]+\](?!\])/g, " ")
        .replace(/\*\*([^*\n]+)\*\*/g, "$1")
        .replace(/\*([^*\n]+)\*/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
      if (!clean || !/[\p{L}\p{N}]/u.test(clean)) return [];
      const wordCount = (s: string) => s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
      if (wordCount(clean) <= maxWords && clean.length <= maxChars) return [clean];
      const sentences = clean.match(/[^.!?]+[.!?]+["'»”)]*|[^.!?]+$/g) || [clean];
      const chunks: string[] = [];
      let current = "";
      let currentWords = 0;
      for (const rawSentence of sentences) {
        const s = rawSentence.trim();
        if (!s || !/[\p{L}\p{N}]/u.test(s)) continue;
        const sWords = wordCount(s);
        const wouldExceedWords = currentWords + sWords > maxWords;
        const wouldExceedChars = current.length + 1 + s.length > maxChars;
        if (current && (wouldExceedWords || wouldExceedChars)) {
          chunks.push(current);
          current = s;
          currentWords = sWords;
        } else {
          current = current ? `${current} ${s}` : s;
          currentWords += sWords;
        }
      }
      if (current && /[\p{L}\p{N}]/u.test(current)) chunks.push(current);
      return chunks;
    },

    setTtsCacheBuffer(key: string, arrayBuf: ArrayBuffer) {
      if (this.ttsBufferCache.has(key)) this.ttsBufferCache.delete(key);
      this.ttsBufferCache.set(key, arrayBuf);
      if (this.ttsBufferCache.size > 40) {
        const oldest = this.ttsBufferCache.keys().next().value;
        if (oldest) this.ttsBufferCache.delete(oldest);
      }
    },

    async fetchLocalTtsRawBytes(
      engine: string,
      text: string,
      voice: string,
      speed: number,
      applyLexicon = true,
      priority: "high" | "low" = "high",
      signal: AbortSignal | undefined = undefined,
    ): Promise<ArrayBuffer> {
      const cacheKey = `${engine}|${voice}|${Number(speed || 1).toFixed(2)}|${applyLexicon ? "lex" : "raw"}|${text}`;
      const cached = this.ttsBufferCache.get(cacheKey);
      if (cached) {
        this.setTtsCacheBuffer(cacheKey, cached);
        return cached;
      }
      let inflight = this.ttsBufferInflight.get(cacheKey);
      if (!inflight) {
        inflight = (async () => {
          const res = await fetch("./api/tts/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal,
            body: JSON.stringify({
              engine,
              text,
              voice,
              speed,
              priority,
              sessionId: this.activeSession?.id || undefined,
              applyLexicon,
            }),
          });
          if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || `${engine}-Fehler (${res.status})`);
          }
          const buf = await res.arrayBuffer();
          this.setTtsCacheBuffer(cacheKey, buf);
          return buf;
        })().finally(() => {
          this.ttsBufferInflight.delete(cacheKey);
        });
        this.ttsBufferInflight.set(cacheKey, inflight);
      }
      return await inflight;
    },

    async fetchLocalTtsAudioBuffer(
      ctx: AudioContext,
      engine: string,
      text: string,
      voice: string,
      speed: number,
      signal?: AbortSignal,
    ): Promise<AudioBuffer> {
      const rawBuf = await this.fetchLocalTtsRawBytes(engine, text, voice, speed, true, "high", signal);
      return await ctx.decodeAudioData(rawBuf.slice(0));
    },

    async speakViaLocalEngine(
      engine: string,
      text: string,
      gender: string,
      messageId = "",
      msg: SessionMessage | null = null,
      overrideCfg: TtsVoiceConfig | null = null,
    ) {
      const effectiveEngine = "supertonic";
      const slot = overrideCfg?.voice
        ? { voice: overrideCfg.voice, speedFactor: 1.0 }
        : this.resolveLocalVoiceForEngine(effectiveEngine, msg, gender);
      const voice = slot.voice;
      const baseSpeed = overrideCfg?.speed ? Number(overrideCfg.speed) : Number(this.ttsRate || 1);
      const speed = Math.max(0.5, Math.min(2.0, Number((baseSpeed * slot.speedFactor).toFixed(2))));
      const pitch = Math.max(0.5, Math.min(2.0, Number(overrideCfg?.pitch || 1.0)));
      const ctx = this.unlockTtsAudioContext();
      if (!ctx) {
        this.error = "Web Audio API wird von diesem Browser nicht unterstützt.";
        return;
      }
      const chunks = this.splitTtsChunks(text);
      if (chunks.length === 0) return;

      const controller = new AbortController();
      this.ttsAbortController = controller;
      const signal = controller.signal;
      this.ttsPlaybackActive = true;
      this.error = "";
      try {
        let nextPromise = this.fetchLocalTtsAudioBuffer(ctx, effectiveEngine, chunks[0], voice, speed, signal);
        for (let idx = 0; idx < chunks.length; idx++) {
          const audioBuffer = await nextPromise;
          if (signal.aborted) return;
          if (typeof document !== "undefined" && document.hidden && this.ttsStopOnHide) {
            this.stopSpeaking();
            return;
          }
          if (messageId && this.speakingMessageId !== messageId) return;
          if (idx + 1 < chunks.length) {
            nextPromise = this.fetchLocalTtsAudioBuffer(ctx, effectiveEngine, chunks[idx + 1], voice, speed, signal);
          } else if (messageId) {
            const upcoming = this.findNextSpeakableMessage(messageId);
            if (upcoming) {
              const upCfg = this.resolveMessageTtsConfig(upcoming);
              if (upCfg.engine === "supertonic") {
                const upChunks = this.splitTtsChunks(upcoming.content);
                if (upChunks.length > 0) {
                  const upGender = this.resolveMessageVoiceGender(upcoming);
                  const upVoice = upCfg.voice || this.resolveLocalVoiceForEngine(upCfg.engine, upcoming, upGender).voice;
                  void this.fetchLocalTtsRawBytes(upCfg.engine, upChunks[0], upVoice, upCfg.speed || speed, true, "high", signal)
                    .catch(() => {});
                }
              }
            }
          }
          if (ctx.state === "suspended") {
            await Promise.race([
              ctx.resume().catch(() => {}),
              new Promise((r) => setTimeout(r, 400)),
            ]);
          }
          await new Promise<void>((resolve) => {
            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.playbackRate.value = engine === "supertonic" ? speed : 1.0;
            if (pitch !== 1.0 && typeof source.detune !== "undefined") {
              source.detune.value = Math.round(1200 * Math.log2(pitch));
            }
            source.connect(ctx.destination);
            this.ttsAudioSource = source;
            this.ttsAudioResolve = resolve;
            source.onended = () => {
              if (this.ttsAudioSource === source) {
                this.ttsAudioSource = null;
              }
              if (this.ttsAudioResolve === resolve) {
                this.ttsAudioResolve = null;
              }
              resolve();
            };
            source.start(0);
          });
          if (messageId && this.speakingMessageId !== messageId) return;
        }

        if (!messageId) return;
        const nextMsg = this.findNextSpeakableMessage(messageId);
        if (!nextMsg) {
          this.speakingMessageId = "";
          return;
        }
        this.speechNextTimer = setTimeout(() => {
          this.speechNextTimer = null;
          if (this.speakingMessageId !== messageId) return;
          this.speakMessage(nextMsg);
        }, 450);
      } catch (err) {
        if ((err instanceof DOMException && err.name === "AbortError") || signal.aborted) {
          return;
        }
        if (messageId && this.speakingMessageId === messageId) {
          this.speakingMessageId = "";
        }
        this.error = err instanceof Error ? err.message : `${engine}-Wiedergabe fehlgeschlagen`;
      } finally {
        if (this.ttsAbortController === controller) {
          this.ttsAbortController = null;
        }
        if (!messageId || this.speakingMessageId !== messageId) {
          this.ttsPlaybackActive = false;
        }
      }
    },

    speakViaBrowser(
      cleanText: string,
      gender: string,
      explicitVoiceUri = "",
      rate = 1.0,
      pitch = 1.0,
      messageId = "",
    ) {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        this.error = "Browser-Sprachausgabe (Web Speech API) wird nicht unterstützt. Bitte Supertonic wählen.";
        return;
      }
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = "de-DE";
      const allVoices = globalThis.speechSynthesis.getVoices();
      if (allVoices.length === 0) {
        this.error = "Keine Browser-TTS-Stimmen auf diesem System verfügbar. Bitte Supertonic in den Einstellungen wählen.";
        return;
      }
      const explicitVoice = explicitVoiceUri ? allVoices.find((v) => v.voiceURI === explicitVoiceUri || v.name === explicitVoiceUri) : null;
      if (explicitVoice) {
        utter.voice = explicitVoice;
        if (explicitVoice.lang) utter.lang = explicitVoice.lang;
      } else {
        const { voice, matchedGender } = this.pickGermanVoice(allVoices, gender);
        if (voice) {
          utter.voice = voice;
          if (voice.lang) utter.lang = voice.lang;
        }
        if (pitch === 1.0 && !matchedGender && gender) {
          utter.pitch = gender === "female" ? 1.12 : 0.86;
        }
      }
      utter.rate = rate || this.ttsRate || 1;
      if (pitch !== 1.0) utter.pitch = pitch;
      if (messageId) {
        utter.onend = () => {
          if (this.speakingMessageId !== messageId) return;
          const nextMsg = this.findNextSpeakableMessage(messageId);
          if (!nextMsg) {
            this.speakingMessageId = "";
            return;
          }
          this.speechNextTimer = setTimeout(() => {
            this.speechNextTimer = null;
            if (this.speakingMessageId !== messageId) return;
            this.speakMessage(nextMsg);
          }, 450);
        };
        utter.onerror = (ev) => {
          if (this.speakingMessageId === messageId) {
            this.speakingMessageId = "";
          }
          const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error;
          if (errCode && errCode !== "canceled" && errCode !== "interrupted") {
            this.error = `Browser-TTS-Fehler (${errCode}). Bitte ggf. Supertonic wählen.`;
          }
        };
        this.speakingMessageId = messageId;
      }
      globalThis.speechSynthesis.speak(utter);
    },
  };
}
