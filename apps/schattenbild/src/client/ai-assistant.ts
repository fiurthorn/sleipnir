/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { AiContextSnapshot, AiMessage, ModelGroup, SchattenbildStore } from "./types.ts";

/** KI-Werkstatt- und Lektor-Assistent-Methoden inkl. Modell-Gruppierung und Snippet-Übernahme. */
export function createAiAssistantMethods(): Record<string, unknown> & ThisType<SchattenbildStore> {
  return {
    get activeAiMode(): "workshop" | "lektor" {
      return this.rightTab === "lektor" ? "lektor" : "workshop";
    },

    get modelGroups(): ModelGroup[] {
      const groups = new Map<string, ModelGroup>();
      for (const m of this.models || []) {
        const key = m.provider || "default";
        let group = groups.get(key);
        if (!group) {
          group = { id: key, label: m.providerName || key, models: [] };
          groups.set(key, group);
        }
        group.models.push(m);
      }
      return Array.from(groups.values());
    },

    get activeAiModelId(): string {
      return this.activeAiMode === "lektor" ? this.aiModelLektor : this.aiModelWorkshop;
    },

    get activeAiMessages(): AiMessage[] {
      return this.aiMessages[this.activeAiMode] || [];
    },

    get aiInputDraft(): string {
      return this.aiInput[this.activeAiMode] || "";
    },

    set aiInputDraft(val: string) {
      this.aiInput[this.activeAiMode] = val;
    },

    setAiModel(modelId: string) {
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

    captureEditorSelection(): string {
      const el = document.getElementById("sb-editor") as HTMLTextAreaElement | null;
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

    autoResizeAiInput(el: HTMLTextAreaElement | null) {
      if (!el) return;
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 144) + "px";
    },

    handleAiKeydown(event: KeyboardEvent) {
      if (event && event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        void this.sendAiPrompt();
      }
    },

    sendAiQuick(text: string) {
      this.aiInput[this.activeAiMode] = text;
      void this.sendAiPrompt();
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
      const contextSnapshot: AiContextSnapshot = {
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
        const data = (await res.json().catch(() => ({}))) as { error?: string; reply?: string };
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

    async copyAiReply(content: string) {
      try {
        await navigator.clipboard.writeText(String(content || ""));
      } catch {
        this.error = "Konnte Antwort nicht kopieren.";
      }
    },

    applyAiSnippetToEditor(msgOrContent: string | Partial<AiMessage>) {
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

      const normHead = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 40);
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
  };
}
