/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { PronunciationEntry, PronunciationValidationResult, SkaldStore, TtsVoiceItem } from "../types.ts";

/** TTS-Engine-Status, Settings-Modal und Aussprache-Wörterbuch. */
export function createTtsSettingsMethods(): ThisType<SkaldStore> {
  return {
    isLocalTtsEngine(): boolean {
      return this.ttsEngine === "supertonic";
    },

    isActiveLocalTtsAvailable(): boolean {
      if (this.ttsEngine === "supertonic") return this.ttsSupertonicAvailable;
      return false;
    },

    openSettingsModal() {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      this.refreshTtsVoices();
      void this.loadPronunciationEntries();
      void this.refreshSupertonicStatus();
      this.showSettingsModal = true;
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
          };
        };
        const st = data.engines?.supertonic;
        this.ttsSupertonicAvailable = Boolean(st ? st.available : data.available);
        this.ttsSupertonicVoices = Array.isArray(st?.voices) ? st.voices : (Array.isArray(data.voices) ? data.voices : []);
        if (this.ttsEngine !== "supertonic" && this.ttsEngine !== "browser") {
          this.setTtsEngine(this.ttsSupertonicAvailable ? "supertonic" : "browser");
        }
      } catch {
        this.ttsSupertonicAvailable = false;
      }
    },

    setTtsEngine(engine: string) {
      this.ttsEngine = engine === "supertonic" ? "supertonic" : "browser";
      try {
        localStorage.setItem("skaldmate_tts_engine_v1", this.ttsEngine);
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
        const res = await fetch("./api/tts/pronunciation/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ipa }),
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
      const engine = "supertonic";
      const voice = this.ttsSupertonicMale || "M1";
      const sampleText = `Aussprachetest: ${entry.respelling || term}.`;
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
  };
}
