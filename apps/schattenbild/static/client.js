/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

document.addEventListener("alpine:init", () => {
  Alpine.data("schattenbild", () => ({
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
        const target = (this.activeEpisodeId && this.episodes.find((e) => e.id === this.activeEpisodeId)) || this.episodes[0];
        await this.selectEpisode(target.id);
        if (this.rightTab === "render") {
          this.refreshExportsAndMedia();
        }
      }
    },

    get wordCountLabel() {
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

    formatKb(bytes) {
      return `${Math.max(1, Math.round((Number(bytes) || 0) / 1024))} KB`;
    },

    exportDownloadUrl(fileName) {
      return `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${encodeURIComponent(fileName)}?download=1`;
    },

    openRenderTab() {
      this.rightTab = "render";
      this.refreshExportsAndMedia();
    },

    async loadConfig() {
      try {
        const res = await fetch("./api/config");
        if (!res.ok) return;
        const data = await res.json();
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

    get activeAiMode() {
      return this.rightTab === "lektor" ? "lektor" : "workshop";
    },

    get modelGroups() {
      const groups = new Map();
      for (const m of this.models || []) {
        const key = m.provider || "default";
        if (!groups.has(key)) {
          groups.set(key, { id: key, label: m.providerName || key, models: [] });
        }
        groups.get(key).models.push(m);
      }
      return Array.from(groups.values());
    },

    get editorLineNumbers() {
      const count = String(this.rawMarkdown || "").split("\n").length;
      const lines = [];
      for (let i = 1; i <= count; i++) lines.push(i);
      return lines.join("\n");
    },

    syncEditorScroll(e) {
      const gutter = document.getElementById("sb-editor-gutter");
      if (gutter && e?.target) {
        gutter.scrollTop = e.target.scrollTop;
      }
    },

    get activeAiModelId() {
      return this.activeAiMode === "lektor" ? this.aiModelLektor : this.aiModelWorkshop;
    },

    get activeAiMessages() {
      return this.aiMessages[this.activeAiMode] || [];
    },

    get aiInputDraft() {
      return this.aiInput[this.activeAiMode] || "";
    },

    set aiInputDraft(val) {
      this.aiInput[this.activeAiMode] = val;
    },

    setAiModel(modelId) {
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
      const data = await res.json();
      this.episodes = data.episodes || [];
    },

    async selectEpisode(id) {
      if (!id) return;
      const res = await fetch(`./api/episodes/${encodeURIComponent(id)}`);
      if (!res.ok) return;
      const data = await res.json();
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
      const title = window.prompt("Titel der neuen Episode:", "Akte Voss #02 – Neue Spur");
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
      const data = await res.json();
      await this.loadEpisodes();
      await this.selectEpisode(data.episode.id);
    },

    onEditorInput() {
      this.dirty = true;
      if (this.parseTimer) clearTimeout(this.parseTimer);
      this.parseTimer = setTimeout(() => {
        this.parseTimer = null;
        this.refreshLiveParse();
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
        const data = await res.json();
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
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Speichern fehlgeschlagen");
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

    handleEditorKeydown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        this.saveEpisode();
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

    captureEditorSelection() {
      const el = document.getElementById("sb-editor");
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

    autoResizeAiInput(el) {
      if (!el) return;
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 144) + "px";
    },

    handleAiKeydown(event) {
      if (event && event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        this.sendAiPrompt();
      }
    },

    sendAiQuick(text) {
      this.aiInput[this.activeAiMode] = text;
      this.sendAiPrompt();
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
      const contextSnapshot = {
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
        const data = await res.json().catch(() => ({}));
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

    async copyAiReply(content) {
      try {
        await navigator.clipboard.writeText(String(content || ""));
      } catch {
        this.error = "Konnte Antwort nicht kopieren.";
      }
    },

    applyAiSnippetToEditor(msgOrContent) {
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

      const normHead = (s) => s.replace(/\s+/g, " ").trim().slice(0, 40);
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

    voiceForSpeaker(speaker) {
      const fig = this.meta?.figuren?.[speaker];
      return fig?.stimme || "M1";
    },

    getOrUnlockAudioCtx() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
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

    async playTtsPreview(text, voice, applyLexicon = true) {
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
          const data = await res.json().catch(() => ({}));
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

    previewSegment(seg) {
      if (!seg?.rawText) return;
      this.playTtsPreview(seg.rawText, this.voiceForSpeaker(seg.speaker));
    },

    previewSelection() {
      const el = document.getElementById("sb-editor");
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
      this.playTtsPreview(snippet, this.voiceForSpeaker(speaker));
    },

    // Global Lexicon
    async loadLexicon() {
      const res = await fetch("./api/lexicon");
      if (!res.ok) return;
      const data = await res.json();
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

    previewLexiconRow(row) {
      const spoken = String(row?.replacement || row?.pattern || "").trim();
      if (!spoken) return;
      this.playTtsPreview(spoken, this.lexiconVoice || "M1", false);
    },

    removeLexiconRow(idx) {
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
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Lexikon konnte nicht gespeichert werden");
        this.lexicon = data.entries || [];
        await this.refreshLiveParse();
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Lexikon-Fehler";
      }
    },

    // Phase 3: Render & Media
    async refreshExportsAndMedia() {
      if (!this.activeEpisodeId) return;
      try {
        const [expRes, medRes] = await Promise.all([
          fetch(`./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports`),
          fetch("./api/media"),
        ]);
        if (expRes.ok) {
          const expData = await expRes.json();
          this.exportsList = expData.files || [];
          const latestAudio = this.exportsList.find((f) => f.fileName === "full-audio.mp3" || f.fileName === "preview-2m.mp3") ||
            this.exportsList.find((f) => f.fileName.endsWith(".mp3") || f.fileName.endsWith(".wav"));
          if (latestAudio) {
            this.previewAudioUrl = `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${
              encodeURIComponent(latestAudio.fileName)
            }?v=${Date.now()}`;
          }
          const latestVideo = this.exportsList.find((f) => f.fileName === "full-video.mp4" || f.fileName === "preview-2m.mp4");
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
          this.mediaAssets = await medRes.json();
        }
      } catch {
        // ignore transient refresh errors
      }
    },

    async startRender(mode) {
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
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.jobId) throw new Error(data.error || "Render-Start fehlgeschlagen");
        const jobId = data.jobId;

        while (true) {
          await new Promise((r) => setTimeout(r, 600));
          const stRes = await fetch(
            `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/render/${encodeURIComponent(jobId)}`,
          );
          const st = await stRes.json().catch(() => ({}));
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
              this.renderStatusLabel = `Rendere 1080p MP4: ${vp.percent}% (${Math.round(vp.outTimeSec)}/${vp.totalSec}s · ${vp.speed}${etaText})`;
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

    async uploadMediaAsset(kind, event) {
      const file = event?.target?.files?.[0];
      if (!file) return;
      this.error = "";
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(`./api/media/${kind}`, { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Upload fehlgeschlagen");
        await this.refreshExportsAndMedia();
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Upload-Fehler";
      } finally {
        if (event?.target) event.target.value = "";
      }
    },

    async deleteExportFile(fileName) {
      if (!this.activeEpisodeId || !fileName) return;
      if (!confirm(`Export-Datei "${fileName}" wirklich löschen?`)) return;
      this.error = "";
      try {
        const res = await fetch(
          `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${encodeURIComponent(fileName)}`,
          { method: "DELETE" },
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Löschen fehlgeschlagen");
        if (this.previewAudioUrl.includes(`/${encodeURIComponent(fileName)}`)) this.previewAudioUrl = "";
        if (this.previewVideoUrl.includes(`/${encodeURIComponent(fileName)}`)) this.previewVideoUrl = "";
        if (fileName === "thumbnail.jpg") this.previewThumbnailUrl = "";
        await this.refreshExportsAndMedia();
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Lösch-Fehler";
      }
    },

    async deleteMediaAsset(kind, fileName) {
      if (!fileName) return;
      if (!confirm(`Datei "${fileName}" wirklich löschen?`)) return;
      this.error = "";
      try {
        const res = await fetch(`./api/media/${kind}/${encodeURIComponent(fileName)}`, { method: "DELETE" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Löschen fehlgeschlagen");
        await this.refreshExportsAndMedia();
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Lösch-Fehler";
      }
    },

    async renderThumbnailFromFile(event) {
      const file = event?.target?.files?.[0];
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
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Thumbnail-Render fehlgeschlagen");
        await this.refreshExportsAndMedia();
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Thumbnail-Fehler";
      } finally {
        this.thumbnailLoading = false;
        if (event?.target) event.target.value = "";
      }
    },
  }));
});
