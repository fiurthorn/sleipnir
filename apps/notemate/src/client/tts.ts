/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { NotemateStore, SpeakSegment } from "./types.ts";

export function createTtsMethods(): ThisType<NotemateStore> {
  return {
    parseNoteVoices(raw: string) {
      const text = String(raw || "");
      const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
      if (!match) return { voiceMap: {}, body: text };
      const fm = match[1];
      const body = text.slice(match[0].length);
      const voiceMap: Record<string, string> = {};
      const lines = fm.split(/\r?\n/);
      let inVoices = false;
      for (const line of lines) {
        if (/^voices:\s*$/.test(line)) {
          inVoices = true;
          continue;
        }
        if (inVoices) {
          const kv = line.match(/^\s+([^:]+):\s*(.*)$/);
          if (!kv) {
            if (/^\S/.test(line)) inVoices = false;
            continue;
          }
          const speaker = kv[1].trim().replace(/^["']|["']$/g, "");
          const gender = kv[2].trim().replace(/^["']|["']$/g, "");
          if (speaker) voiceMap[speaker] = gender;
        }
      }
      return { voiceMap, body };
    },

    cleanSpeakText(text: string): string {
      return String(text || "")
        .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\*\*([^*\n]+)\*\*/g, "$1")
        .replace(/\*([^*\n]+)\*/g, "$1")
        .replace(/^#+\s+/gm, "")
        .replace(/^>\s?/gm, "")
        .trim();
    },

    buildSpeakSegments(raw: string): SpeakSegment[] {
      const { voiceMap, body } = this.parseNoteVoices(raw);
      const blocks = body.split(/\r?\n\s*\r?\n/);
      const segments: SpeakSegment[] = [];
      let inCodeBlock = false;
      for (const rawBlock of blocks) {
        const block = rawBlock.trim();
        if (!block) continue;
        if (block.startsWith("```")) {
          inCodeBlock = !inCodeBlock;
          continue;
        }
        if (inCodeBlock || /^[-*_]{3,}$/.test(block)) continue;

        const narratorMatch = block.match(/^>\s*\*([^*:\n]+):\*\s*([\s\S]+)$/);
        if (narratorMatch) {
          const speaker = narratorMatch[1].trim();
          const text = this.cleanSpeakText(narratorMatch[2]);
          if (text) segments.push({ speaker, gender: voiceMap[speaker] || "", text });
          continue;
        }

        const speakerMatch = block.match(/^\*\*([^*:\n]+):\*\*\s*([\s\S]+)$/);
        if (speakerMatch) {
          const speaker = speakerMatch[1].trim();
          const text = this.cleanSpeakText(speakerMatch[2]);
          if (text) segments.push({ speaker, gender: voiceMap[speaker] || "", text });
          continue;
        }

        const plainSpeakerMatch = block.match(/^([A-Za-zÄÖÜäöüß0-9 _-]{2,40}):\s+([\s\S]+)$/);
        if (plainSpeakerMatch && voiceMap[plainSpeakerMatch[1].trim()] !== undefined) {
          const speaker = plainSpeakerMatch[1].trim();
          const text = this.cleanSpeakText(plainSpeakerMatch[2]);
          if (text) segments.push({ speaker, gender: voiceMap[speaker] || "", text });
          continue;
        }

        const text = this.cleanSpeakText(block);
        if (text) segments.push({ speaker: "", gender: "", text });
      }
      return segments;
    },

    pickGermanVoice(voices: SpeechSynthesisVoice[], gender: string) {
      const deVoices = (voices || []).filter((v) => v.lang?.toLowerCase().startsWith("de"));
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

    stopSpeakingNote() {
      if (this.speechQueueTimer !== null) {
        clearTimeout(this.speechQueueTimer);
        this.speechQueueTimer = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        globalThis.speechSynthesis.cancel();
      }
      this.isSpeakingNote = false;
    },

    toggleSpeakNote() {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        this.showToast("Sprachausgabe wird von diesem Browser nicht unterstützt.");
        return;
      }
      if (this.isSpeakingNote) {
        this.stopSpeakingNote();
        return;
      }
      const segments = this.buildSpeakSegments(this.noteContent);
      if (segments.length === 0) {
        this.showToast("Kein vorlesbarer Text in dieser Notiz.");
        return;
      }
      globalThis.speechSynthesis.cancel();
      this.isSpeakingNote = true;

      const speakAt = (idx: number) => {
        if (!this.isSpeakingNote || idx >= segments.length) {
          this.isSpeakingNote = false;
          return;
        }
        const seg = segments[idx];
        const utter = new SpeechSynthesisUtterance(seg.text);
        utter.lang = "de-DE";
        const { voice, matchedGender } = this.pickGermanVoice(globalThis.speechSynthesis.getVoices(), seg.gender);
        if (voice) utter.voice = voice;
        if (!matchedGender && seg.gender) {
          utter.pitch = seg.gender === "female" ? 1.12 : 0.86;
        }
        utter.onend = () => {
          if (!this.isSpeakingNote) return;
          if (idx + 1 >= segments.length) {
            this.isSpeakingNote = false;
            return;
          }
          this.speechQueueTimer = setTimeout(() => {
            this.speechQueueTimer = null;
            speakAt(idx + 1);
          }, 450);
        };
        utter.onerror = () => {
          this.isSpeakingNote = false;
        };
        globalThis.speechSynthesis.speak(utter);
      };

      speakAt(0);
    },
  };
}
