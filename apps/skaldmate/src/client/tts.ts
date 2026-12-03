/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type {
  AudioExportMeta,
  PronunciationEntry,
  PronunciationValidationResult,
  SessionMessage,
  SkaldStore,
  TtsVoiceConfig,
  TtsVoiceItem,
  VoiceFormTarget,
} from "./types.ts";

export function createTtsMethods(): ThisType<SkaldStore> {
  return {
    isLocalTtsEngine(): boolean {
      return this.ttsEngine === "supertonic" || this.ttsEngine === "piper";
    },

    isActiveLocalTtsAvailable(): boolean {
      if (this.ttsEngine === "piper") return this.ttsPiperAvailable;
      if (this.ttsEngine === "supertonic") return this.ttsSupertonicAvailable;
      return false;
    },

    openSettingsModal() {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      this.refreshTtsVoices();
      void this.loadPronunciationEntries();
      void this.refreshSupertonicStatus().then(() => {
        if (this.isLocalTtsEngine() && this.isActiveLocalTtsAvailable() && this.ttsPrefetch) {
          void this.prefetchSampleVoices();
        }
      });
      this.showSettingsModal = true;
    },

    setTtsPrefetch(enabled: boolean) {
      this.ttsPrefetch = Boolean(enabled);
      try {
        localStorage.setItem("skaldmate_tts_prefetch_v1", String(this.ttsPrefetch));
      } catch {
        // ignore storage errors
      }
    },

    setTtsStopOnHide(enabled: boolean) {
      this.ttsStopOnHide = Boolean(enabled);
      try {
        localStorage.setItem("skaldmate_tts_stop_on_hide_v1", String(this.ttsStopOnHide));
      } catch {
        // ignore storage errors
      }
    },

    async refreshSupertonicStatus() {
      try {
        const res = await fetch("./api/tts/status");
        if (!res.ok) return;
        const data = (await res.json()) as {
          available?: boolean;
          voices?: TtsVoiceItem[];
          engines?: {
            supertonic?: { available?: boolean; voices?: TtsVoiceItem[] };
            piper?: { available?: boolean; voices?: TtsVoiceItem[] };
          };
        };
        const st = data.engines?.supertonic;
        const pi = data.engines?.piper;
        this.ttsSupertonicAvailable = Boolean(st ? st.available : data.available);
        this.ttsSupertonicVoices = Array.isArray(st?.voices) ? st.voices : (Array.isArray(data.voices) ? data.voices : []);
        this.ttsPiperAvailable = Boolean(pi?.available);
        this.ttsPiperVoices = Array.isArray(pi?.voices) ? pi.voices : [];
        if (this.ttsPiperVoices.length > 0) {
          const validIds = new Set(this.ttsPiperVoices.map((v) => v.id));
          if (!validIds.has(this.ttsPiperFemale)) this.ttsPiperFemale = this.ttsPiperVoices[0].id;
          if (!validIds.has(this.ttsPiperMale)) this.ttsPiperMale = this.ttsPiperVoices[0].id;
        }
      } catch {
        this.ttsSupertonicAvailable = false;
        this.ttsPiperAvailable = false;
      }
    },

    setTtsEngine(engine: string) {
      this.ttsEngine = engine === "supertonic" || engine === "piper" ? engine : "browser";
      try {
        localStorage.setItem("skaldmate_tts_engine_v1", this.ttsEngine);
      } catch {
        // ignore storage errors
      }
    },

    setPiperVoice(gender: "female" | "male", voiceId: string) {
      const fallback = this.ttsPiperVoices[0]?.id || "de_DE-thorsten-medium";
      const val = String(voiceId || fallback);
      const key = gender === "female" ? "skaldmate_tts_piper_female_v1" : "skaldmate_tts_piper_male_v1";
      if (gender === "female") this.ttsPiperFemale = val;
      else this.ttsPiperMale = val;
      try {
        localStorage.setItem(key, val);
      } catch {
        // ignore storage errors
      }
    },

    async loadPronunciationEntries() {
      try {
        const scopeId = this.activeSession?.id ? `?scopeId=${encodeURIComponent(this.activeSession.id)}` : "";
        const res = await fetch(`./api/tts/pronunciation${scopeId}`);
        if (!res.ok) return;
        const data = (await res.json()) as { entries?: PronunciationEntry[] };
        const all = Array.isArray(data.entries) ? data.entries : [];
        this.pronunciationEntries = all.filter((e) => this.pronunciationScope === "session" ? e.scope === "session" : e.scope !== "session");
      } catch {
        // ignore
      }
    },

    addPronunciationEntry() {
      const id = `lex-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      this.pronunciationEntries.unshift({
        id,
        term: "",
        language: "de",
        ipa: "",
        respelling: "",
        caseSensitive: false,
        scope: this.pronunciationScope,
        scopeId: this.pronunciationScope === "session" ? (this.activeSession?.id || undefined) : undefined,
      });
    },

    removePronunciationEntry(id: string) {
      this.pronunciationEntries = this.pronunciationEntries.filter((e) => e.id !== id);
    },

    async savePronunciationEntries() {
      const scope: "global" | "session" = this.pronunciationScope === "session" && this.activeSession?.id ? "session" : "global";
      const cleanEntries = this.pronunciationEntries
        .filter((e) => String(e.term || "").trim().length > 0)
        .map((e) => ({
          ...e,
          term: String(e.term).trim(),
          language: String(e.language || "de").trim(),
          ipa: String(e.ipa || "").trim(),
          respelling: String(e.respelling || "").trim(),
          caseSensitive: Boolean(e.caseSensitive),
          scope,
          scopeId: scope === "session" ? this.activeSession?.id : undefined,
        }));
      try {
        const res = await fetch("./api/tts/pronunciation", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope,
            scopeId: scope === "session" ? this.activeSession?.id : undefined,
            entries: cleanEntries,
          }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          this.pronunciationStatus = err.error || "Speichern fehlgeschlagen";
          return;
        }
        const data = (await res.json()) as { entries?: PronunciationEntry[] };
        this.pronunciationEntries = Array.isArray(data.entries) ? data.entries : cleanEntries;
        this.pronunciationStatus = "";
        this.closeSettingsModal();
      } catch {
        this.pronunciationStatus = "Netzwerkfehler";
      }
    },

    async lookupPronunciationIpa(entry: PronunciationEntry) {
      const term = String(entry?.term || "").trim();
      if (!term) return;
      this.pronunciationStatus = `Suche IPA für „${term}“…`;
      try {
        const lang = encodeURIComponent(entry.language || "de");
        const res = await fetch(`./api/tts/ipa-lookup?term=${encodeURIComponent(term)}&language=${lang}`);
        const data = (await res.json().catch(() => ({}))) as { ipa?: string };
        if (data?.ipa) {
          entry.ipa = data.ipa;
          this.pronunciationStatus = `IPA gefunden: ${data.ipa}`;
          await this.validatePronunciationEntry(entry);
        } else {
          this.pronunciationStatus = `Kein Wiktionary-IPA für „${term}“ gefunden`;
        }
      } catch {
        this.pronunciationStatus = "IPA-Lookup fehlgeschlagen";
      }
    },

    async validatePronunciationEntry(entry: PronunciationEntry) {
      const ipa = String(entry?.ipa || "").trim();
      if (!ipa) {
        delete this.pronunciationValidation[entry.id];
        return;
      }
      try {
        const voice = this.ttsPiperMale || this.ttsPiperFemale || "de_DE-thorsten-medium";
        const res = await fetch("./api/tts/pronunciation/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ipa, voice }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as PronunciationValidationResult;
        this.pronunciationValidation = {
          ...this.pronunciationValidation,
          [entry.id]: data,
        };
      } catch {
        // ignore validation error
      }
    },

    async previewPronunciationEntry(entry: PronunciationEntry) {
      const term = String(entry?.term || "").trim();
      if (!term) return;
      const engine = this.isLocalTtsEngine() ? this.ttsEngine : (this.ttsPiperAvailable ? "piper" : "supertonic");
      const voice = engine === "piper" ? (this.ttsPiperMale || this.ttsPiperFemale || "de_DE-thorsten-medium") : (this.ttsSupertonicMale || "M1");
      const cleanIpa = String(entry.ipa || "").replace(/^\[+|\]+$/g, "").trim();
      const sampleText = engine === "piper" && cleanIpa ? `Aussprachetest: [[ ${cleanIpa} ]].` : `Aussprachetest: ${entry.respelling || term}.`;
      const ctx = this.unlockTtsAudioContext();
      if (!ctx) return;
      try {
        const buf = await this.fetchLocalTtsRawBytes(engine, sampleText, voice, 1.0, false);
        const audioBuffer = await ctx.decodeAudioData(buf.slice(0));
        if (ctx.state === "suspended") await ctx.resume().catch(() => {});
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);
        source.start(0);
      } catch (err) {
        this.pronunciationStatus = err instanceof Error ? err.message : "Vorhören fehlgeschlagen";
      }
    },

    setSupertonicVoice(gender: "female" | "male", voiceId: string) {
      const val = String(voiceId || (gender === "female" ? "F1" : "M1"));
      const key = gender === "female" ? "skaldmate_tts_st_female_v1" : "skaldmate_tts_st_male_v1";
      if (gender === "female") this.ttsSupertonicFemale = val;
      else this.ttsSupertonicMale = val;
      try {
        localStorage.setItem(key, val);
      } catch {
        // ignore storage errors
      }
    },

    closeSettingsModal() {
      this.showSettingsModal = false;
    },

    refreshTtsVoices() {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const list = globalThis.speechSynthesis.getVoices() || [];
      this.availableVoices = [...list]
        .sort((a, b) => {
          const aDe = a.lang?.toLowerCase().startsWith("de") ? 0 : 1;
          const bDe = b.lang?.toLowerCase().startsWith("de") ? 0 : 1;
          if (aDe !== bDe) return aDe - bDe;
          return (a.name || "").localeCompare(b.name || "");
        })
        .map((v) => ({
          uri: v.voiceURI || v.name,
          name: v.name,
          lang: v.lang || "",
        }));
    },

    setTtsVoice(gender: "female" | "male", voiceUri: string) {
      const val = String(voiceUri || "");
      const key = gender === "female" ? "skaldmate_tts_voice_female_v1" : "skaldmate_tts_voice_male_v1";
      if (gender === "female") this.ttsVoiceFemale = val;
      else this.ttsVoiceMale = val;
      try {
        localStorage.setItem(key, val);
      } catch {
        // ignore storage errors
      }
    },

    setTtsRate(rate: number) {
      const clamped = Math.max(0.75, Math.min(1.4, Number(rate) || 1));
      this.ttsRate = clamped;
      try {
        localStorage.setItem("skaldmate_tts_rate_v1", String(clamped));
      } catch {
        // ignore storage errors
      }
    },

    resolveMessageVoiceGender(msg: SessionMessage | null): string {
      if (!msg) return "";
      if (msg.kind === "user") {
        const persona = this.personas.find((p) => p.id === this.activeSession?.personaId);
        return persona?.voiceGender || "";
      }
      if (msg.kind === "narrator") {
        const gm = this.gameMasters.find((g) => g.id === (msg.speakerId || this.activeSession?.gameMasterId));
        return gm?.voiceGender || "";
      }
      if (msg.kind === "character") {
        const sessionChars = this.activeSession?.sessionCharacters;
        const allChars = [
          ...this.characters,
          ...(Array.isArray(sessionChars) ? sessionChars : []),
        ];
        const char = allChars.find((c) => c.id === msg.speakerId);
        return char?.voiceGender || "";
      }
      return "";
    },

    pickGermanVoice(voices: SpeechSynthesisVoice[], gender: string) {
      const all = voices || [];
      const preferredUri = gender === "female" ? this.ttsVoiceFemale : gender === "male" ? this.ttsVoiceMale : "";
      if (preferredUri) {
        const manual = all.find((v) => (v.voiceURI || v.name) === preferredUri || v.name === preferredUri);
        if (manual) return { voice: manual, matchedGender: true };
      }

      const deVoices = all.filter((v) => v.lang?.toLowerCase().startsWith("de"));
      if (deVoices.length === 0) return { voice: null, matchedGender: false };
      if (gender === "female") {
        const match = deVoices.find((v) =>
          /anna|helena|petra|katja|hedda|marlene|vicki|claire|gisela|sabine|lisa|female|frau|weiblich|deg|deb|dea/i.test(
            `${v.name} ${v.voiceURI}`,
          )
        );
        if (match) return { voice: match, matchedGender: true };
        return { voice: deVoices[0], matchedGender: false };
      }
      if (gender === "male") {
        const match = deVoices.find((v) =>
          /markus|martin|yannick|stefan|conrad|hans|daniel|frank|klaus|male|mann|männlich|ded|def/i.test(
            `${v.name} ${v.voiceURI}`,
          )
        );
        if (match) return { voice: match, matchedGender: true };
        return { voice: deVoices[1] || deVoices[0], matchedGender: deVoices.length > 1 };
      }
      return { voice: deVoices[0], matchedGender: true };
    },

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
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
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
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        alert("Sprachausgabe (Web Speech API) wird von diesem Browser nicht unterstützt.");
        return;
      }
      if (this.speakingMessageId === msg.id) {
        this.stopSpeaking();
        return;
      }
      this.speakMessage(msg);
    },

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

    resolveSupertonicVoiceSlot(msg: SessionMessage | null, gender: string) {
      const prefix = gender === "female" ? "F" : "M";
      const configured = gender === "female" ? (this.ttsSupertonicFemale || "F1") : (this.ttsSupertonicMale || "M1");
      const allAvailable = (this.ttsSupertonicVoices || [])
        .filter((v) => v.gender === gender || String(v.id || "").startsWith(prefix))
        .map((v) => v.id);
      const basePool = allAvailable.length > 0 ? allAvailable : [`${prefix}1`, `${prefix}2`, `${prefix}3`, `${prefix}4`, `${prefix}5`];
      const pool = [configured, ...basePool.filter((id) => id !== configured)];

      if (!msg || !this.activeSession) {
        return { voice: pool[0], speedFactor: 1.0 };
      }

      const targetGender = gender || "male";
      const orderedIds: string[] = [];
      const pushUnique = (id: string) => {
        if (id && !orderedIds.includes(id)) orderedIds.push(id);
      };

      const gmId = this.activeSession.gameMasterId;
      const gm = this.gameMasters.find((g) => g.id === gmId);
      if (gm && (gm.voiceGender || "male") === targetGender) {
        pushUnique(`gm:${gm.id}`);
      }

      for (const c of [...this.activeCast, ...this.activeResidents]) {
        if ((c.voiceGender || "") === targetGender) {
          pushUnique(`char:${c.id}`);
        }
      }

      const speakerKey = msg.kind === "narrator"
        ? `gm:${msg.speakerId || this.activeSession.gameMasterId}`
        : `char:${msg.speakerId || msg.speakerName || msg.id}`;
      pushUnique(speakerKey);

      const slotIndex = Math.max(0, orderedIds.indexOf(speakerKey));
      const voice = pool[slotIndex % pool.length];
      const cycle = Math.floor(slotIndex / pool.length);
      const speedFactor = cycle === 0 ? 1.0 : (cycle % 2 === 1 ? 0.94 : 1.07);
      return { voice, speedFactor };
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

    resolveLocalVoiceForEngine(engine: string, msg: SessionMessage | null, gender: string) {
      if (engine === "piper") {
        const voice = gender === "female"
          ? (this.ttsPiperFemale || this.ttsPiperVoices[0]?.id || "de_DE-thorsten-medium")
          : (this.ttsPiperMale || this.ttsPiperVoices[0]?.id || "de_DE-thorsten-medium");
        return { voice, speedFactor: 1.0 };
      }
      return this.resolveSupertonicVoiceSlot(msg, gender);
    },

    async prefetchSampleVoices() {
      const samples = [
        { gender: "female", text: "Hallo! So klinge ich als weibliche Stimme in deinen Szenen." },
        { gender: "male", text: "Hallo! So klinge ich als männliche Stimme in deinen Szenen." },
      ];
      const engine = this.ttsEngine;
      for (const s of samples) {
        if (!this.isLocalTtsEngine() || !this.ttsPrefetch) return;
        const { voice } = this.resolveLocalVoiceForEngine(engine, null, s.gender);
        try {
          await this.fetchLocalTtsRawBytes(engine, s.text, voice, Number(this.ttsRate || 1), true, "low");
        } catch {
          // ignore background prefetch errors
        }
      }
    },

    async prefetchSupertonicMessages(messages: SessionMessage[]) {
      if (!this.ttsPrefetch || this.ttsPlaybackActive || this.speakingMessageId) return;
      if (!Array.isArray(messages) || messages.length === 0 || this.ttsPrefetchQueueRunning) return;
      const speakable = messages.filter((m) => m && m.kind !== "user" && this.isSpeakableMessage(m));
      if (speakable.length === 0) return;

      this.ttsPrefetchQueueRunning = true;
      try {
        for (const msg of speakable) {
          if (!this.ttsPrefetch || this.ttsPlaybackActive || this.speakingMessageId) break;
          const cfg = this.resolveMessageTtsConfig(msg);
          const engine = cfg.engine;
          if (engine !== "piper" && engine !== "supertonic") continue;
          const gender = this.resolveMessageVoiceGender(msg);
          const voice = cfg.voice || this.resolveLocalVoiceForEngine(engine, msg, gender).voice;
          const speed = cfg.speed || Number(this.ttsRate || 1);
          const chunks = this.splitTtsChunks(msg.content);
          for (const chunk of chunks) {
            if (!this.ttsPrefetch || this.ttsPlaybackActive || this.speakingMessageId) break;
            try {
              await this.fetchLocalTtsRawBytes(engine, chunk, voice, speed, true, "low");
            } catch {
              break;
            }
          }
        }
      } finally {
        this.ttsPrefetchQueueRunning = false;
      }
    },

    normalizeTtsVoiceConfig(raw: unknown): TtsVoiceConfig {
      if (!raw || typeof raw !== "object") {
        return { engine: "", voice: "", speed: 1.0, pitch: 1.0 };
      }
      const r = raw as Record<string, unknown>;
      const engine = r.engine === "piper" || r.engine === "supertonic" || r.engine === "browser" ? r.engine : "";
      const voice = String(r.voice || "");
      const speed = Math.max(0.5, Math.min(2.0, Number(r.speed) || 1.0));
      const pitch = Math.max(0.5, Math.min(2.0, Number(r.pitch) || 1.0));
      return { engine, voice, speed, pitch };
    },

    getVoiceSelectValue(form: VoiceFormTarget): string {
      const cfg = form?.ttsVoice;
      if (!cfg || !cfg.engine || !cfg.voice) return "";
      return `${cfg.engine}:${cfg.voice}`;
    },

    setVoiceSelectValue(form: VoiceFormTarget, rawValue: string) {
      if (!form) return;
      if (!form.ttsVoice) {
        form.ttsVoice = { engine: "", voice: "", speed: 1.0, pitch: 1.0 };
      }
      const val = String(rawValue || "");
      const sep = val.indexOf(":");
      if (sep <= 0) {
        form.ttsVoice.engine = "";
        form.ttsVoice.voice = "";
        return;
      }
      const eng = val.slice(0, sep);
      form.ttsVoice.engine = eng === "piper" || eng === "supertonic" || eng === "browser" ? eng : "";
      form.ttsVoice.voice = val.slice(sep + 1);
    },

    setFormVoiceParam(form: VoiceFormTarget, field: "speed" | "pitch", rawVal: string | number) {
      if (!form) return;
      const current = this.normalizeTtsVoiceConfig(form.ttsVoice);
      const num = Math.max(0.5, Math.min(2.0, Number(rawVal) || 1.0));
      form.ttsVoice = { ...current, [field]: num };
    },

    resolveMessageTtsConfig(msg: SessionMessage | null): TtsVoiceConfig {
      let speaker: { ttsVoice?: TtsVoiceConfig } | null = null;
      if (msg?.kind === "user") {
        const pid = msg.speakerId || this.activeSession?.personaId;
        speaker = this.personas.find((p) => p.id === pid) || null;
      } else if (msg?.kind === "narrator") {
        const gmid = msg.speakerId || this.activeSession?.gameMasterId;
        speaker = this.gameMasters.find((g) => g.id === gmid) || null;
      } else if (msg?.kind === "character") {
        const sid = msg.speakerId || "";
        speaker = this.activeCast.find((c) => c.id === sid) ||
          this.activeResidents.find((c) => c.id === sid) ||
          this.characters.find((c) => c.id === sid) ||
          null;
      }
      const cfg = this.normalizeTtsVoiceConfig(speaker?.ttsVoice);
      if (cfg.engine && cfg.voice) {
        return cfg;
      }
      const fallbackEngine = this.ttsEngine === "piper" || this.ttsEngine === "supertonic" ? this.ttsEngine : "browser";
      return {
        engine: fallbackEngine,
        voice: "",
        speed: Number(this.ttsRate || 1.0),
        pitch: 1.0,
      };
    },

    previewFormVoice(form: VoiceFormTarget) {
      this.stopSpeaking();
      const cfg = this.normalizeTtsVoiceConfig(form?.ttsVoice);
      const gender = form?.voiceGender || "";
      const name = String(form?.name || "").trim() || "dein Charakter";
      const sample = `Hallo! Ich bin ${name}. So klinge ich in deinen Szenen.`;
      const engine = cfg.engine || this.ttsEngine || "browser";
      if (engine === "piper" || engine === "supertonic") {
        void this.speakViaLocalEngine(engine, sample, gender, "", null, cfg.voice ? cfg : null);
        return;
      }
      this.speakViaBrowser(sample, gender, cfg.voice, cfg.speed, cfg.pitch, "");
    },

    async speakViaLocalEngine(
      engine: string,
      text: string,
      gender: string,
      messageId = "",
      msg: SessionMessage | null = null,
      overrideCfg: TtsVoiceConfig | null = null,
    ) {
      const slot = overrideCfg?.voice ? { voice: overrideCfg.voice, speedFactor: 1.0 } : this.resolveLocalVoiceForEngine(engine, msg, gender);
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
        let nextPromise = this.fetchLocalTtsAudioBuffer(ctx, engine, chunks[0], voice, speed, signal);
        for (let idx = 0; idx < chunks.length; idx++) {
          const audioBuffer = await nextPromise;
          if (signal.aborted) return;
          if (typeof document !== "undefined" && document.hidden && this.ttsStopOnHide) {
            this.stopSpeaking();
            return;
          }
          if (messageId && this.speakingMessageId !== messageId) return;
          if (idx + 1 < chunks.length) {
            nextPromise = this.fetchLocalTtsAudioBuffer(ctx, engine, chunks[idx + 1], voice, speed, signal);
          } else if (messageId) {
            const upcoming = this.findNextSpeakableMessage(messageId);
            if (upcoming) {
              const upCfg = this.resolveMessageTtsConfig(upcoming);
              if (upCfg.engine === "piper" || upCfg.engine === "supertonic") {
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
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = "de-DE";
      const allVoices = globalThis.speechSynthesis.getVoices();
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
        utter.onerror = () => {
          if (this.speakingMessageId === messageId) {
            this.speakingMessageId = "";
          }
        };
        this.speakingMessageId = messageId;
      }
      globalThis.speechSynthesis.speak(utter);
    },

    speakMessage(msg: SessionMessage) {
      if (!msg?.id || this.isSceneStateMessage(msg)) return;
      this.stopSpeaking();
      const rawText = String(msg.content || "").trim();
      if (!rawText) return;

      const gender = this.resolveMessageVoiceGender(msg);
      const cfg = this.resolveMessageTtsConfig(msg);
      this.headerHidden = false;
      if (cfg.engine === "piper" || cfg.engine === "supertonic") {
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
          body: JSON.stringify({
            engine: this.ttsEngine === "piper" ? "piper" : "supertonic",
            piperVoice: this.ttsPiperMale || this.ttsPiperFemale || "de_DE-thorsten-medium",
          }),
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
