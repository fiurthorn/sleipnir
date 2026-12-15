/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { SessionMessage, SkaldStore, TtsVoiceConfig, VoiceFormTarget } from "../types.ts";

/** Browser- und Supertonic-Stimmenauswahl, Voice-Config-Formular-Helper und Config-Auflösung. */
export function createTtsVoiceConfigMethods(): ThisType<SkaldStore> {
  return {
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

    resolveLocalVoiceForEngine(_engine: string, msg: SessionMessage | null, gender: string) {
      return this.resolveSupertonicVoiceSlot(msg, gender);
    },

    normalizeTtsVoiceConfig(raw: unknown): TtsVoiceConfig {
      if (!raw || typeof raw !== "object") {
        return { engine: "", voice: "", speed: 1.0, pitch: 1.0 };
      }
      const r = raw as Record<string, unknown>;
      const engine = r.engine === "supertonic" || r.engine === "browser" ? r.engine : "";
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
      form.ttsVoice.engine = eng === "supertonic" || eng === "browser" ? eng : "";
      form.ttsVoice.voice = val.slice(sep + 1);
    },

    getFormVoiceParam(form: VoiceFormTarget, field: "speed" | "pitch"): number {
      const current = this.normalizeTtsVoiceConfig(form?.ttsVoice);
      return current[field] || 1.0;
    },

    setFormVoiceParam(form: VoiceFormTarget, field: "speed" | "pitch", rawVal: string | number) {
      if (!form) return;
      const current = this.normalizeTtsVoiceConfig(form.ttsVoice);
      const num = Math.max(0.5, Math.min(2.0, Number(rawVal) || 1.0));
      form.ttsVoice = { ...current, [field]: num };
    },

    formatTtsRate(rawVal: unknown): string {
      const num = Number(rawVal);
      return `${(Number.isFinite(num) && num > 0 ? num : 1.0).toFixed(2)}x`;
    },

    getActiveSessionVariableList(): Array<{ key: string; value: string }> {
      const vars = this.activeSession?.variables;
      if (!vars || typeof vars !== "object") return [];
      return Object.entries(vars).map(([key, value]) => ({ key, value: String(value ?? "") }));
    },

    getLatestAudioExportUrl(): string {
      if (!this.activeSession?.id) return "#";
      return `./api/sessions/${encodeURIComponent(this.activeSession.id)}/export-audio/latest`;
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
      const fallbackEngine = this.ttsEngine === "supertonic" ? "supertonic" : "browser";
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
      if (engine === "supertonic") {
        void this.speakViaLocalEngine(engine, sample, gender, "", null, cfg.voice ? cfg : null);
        return;
      }
      this.speakViaBrowser(sample, gender, cfg.voice, cfg.speed, cfg.pitch, "");
    },
  };
}
