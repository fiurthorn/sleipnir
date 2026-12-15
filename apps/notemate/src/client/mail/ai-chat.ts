/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { MailAiModelGroupItem, MailChatMessageItem, NotemateStore } from "../types.ts";

/** KI-Mail-Assistent-Drawer inkl. Split-Drag, Modell-Auswahl und Chat-Interaktion. */
export function createMailAiChatMethods(): Partial<NotemateStore> {
  return {
    toggleMailChat(this: NotemateStore) {
      this.mailChatOpen = !this.mailChatOpen;
      if (this.mailChatOpen && this.mailChatModels.length === 0) {
        void this.loadMailAiModels();
      }
    },

    getMailChatPaneStyle(this: NotemateStore): string {
      if (!this.mailChatOpen) {
        return "height: 0%;";
      }
      if (typeof globalThis.innerWidth === "number" && globalThis.innerWidth < 1024) {
        return "height: 100%;";
      }
      const editorPct = Math.min(80, Math.max(15, Number(this.mailEditorSplitPercent) || 58));
      const chatPct = 100 - editorPct;
      return `height: ${chatPct}%;`;
    },

    getMailChatToggleClass(this: NotemateStore): string {
      return this.mailChatOpen ? "btn-primary" : "btn-outline";
    },

    isMailChatUser(role: string): boolean {
      return role === "user";
    },

    isMailChatAssistant(role: string): boolean {
      return role === "assistant";
    },

    hasMailChatTools(item: MailChatMessageItem): boolean {
      return Array.isArray(item.toolsUsed) && item.toolsUsed.length > 0;
    },

    formatMailChatTools(item: MailChatMessageItem): string {
      return Array.isArray(item.toolsUsed) && item.toolsUsed.length > 0 ? `Tools: ${item.toolsUsed.join(", ")}` : "";
    },

    startMailSplitDrag(this: NotemateStore, event: MouseEvent | TouchEvent) {
      const col = document.getElementById("mail-editor-chat-col");
      if (!col) return;
      event.preventDefault();

      const updateFromClientY = (clientY: number) => {
        const rect = col.getBoundingClientRect();
        if (rect.height <= 0) return;
        const rawTopPct = ((clientY - rect.top) / rect.height) * 100;
        const editorPct = 100 - rawTopPct;
        this.mailEditorSplitPercent = Math.round(Math.min(80, Math.max(15, editorPct)));
      };

      const onMouseMove = (e: MouseEvent) => updateFromClientY(e.clientY);
      const onTouchMove = (e: TouchEvent) => {
        if (e.touches.length > 0) {
          updateFromClientY(e.touches[0].clientY);
        }
      };
      const cleanup = () => {
        globalThis.removeEventListener("mousemove", onMouseMove);
        globalThis.removeEventListener("touchmove", onTouchMove);
        globalThis.removeEventListener("mouseup", cleanup);
        globalThis.removeEventListener("touchend", cleanup);
      };

      globalThis.addEventListener("mousemove", onMouseMove);
      globalThis.addEventListener("touchmove", onTouchMove, { passive: true });
      globalThis.addEventListener("mouseup", cleanup);
      globalThis.addEventListener("touchend", cleanup);
    },

    async loadMailAiModels(this: NotemateStore) {
      try {
        const res = await fetch("./api/mail/ai-models");
        if (!res.ok) return;
        const data = (await res.json()) as { groups?: MailAiModelGroupItem[] };
        this.mailChatModels = data.groups ?? [];
        const allIds = this.mailChatModels.flatMap((g) => g.models.map((m) => m.id));
        if (allIds.length > 0 && !allIds.includes(this.mailChatModelId)) {
          this.mailChatModelId = allIds[0];
        }
      } catch {
        // ignore model load error
      }
    },

    clearMailChat(this: NotemateStore) {
      this.mailChatMessages = [];
    },

    onMailChatSubmit(this: NotemateStore, event?: Event) {
      event?.preventDefault?.();
      void this.sendMailChat();
    },

    onMailChatKeydown(this: NotemateStore, event: KeyboardEvent) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        void this.sendMailChat();
      }
    },

    async sendMailChat(this: NotemateStore) {
      const prompt = this.mailChatInput.trim();
      if (!prompt || this.mailChatLoading) return;

      if (this.mailChatModels.length === 0) {
        void this.loadMailAiModels();
      }

      this.mailChatInput = "";
      this.mailChatMessages.push({
        id: `u-${Date.now()}`,
        role: "user",
        content: prompt,
      });
      this.mailChatLoading = true;

      try {
        const res = await fetch("./api/mail/ai-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelId: this.mailChatModelId || undefined,
            messages: this.mailChatMessages.map((m) => ({ role: m.role, content: m.content })),
            draft: {
              account: this.mailAccount,
              to: this.mailTo,
              cc: this.mailCc,
              subject: this.mailSubject,
              markdown: this.mailBody,
            },
          }),
        });
        const data = (await res.json()) as {
          reply?: string;
          toolsUsed?: string[];
          draftPatch?: { to?: string; cc?: string; subject?: string; markdown?: string } | null;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        if (data.draftPatch) {
          if (typeof data.draftPatch.to === "string") this.mailTo = data.draftPatch.to;
          if (typeof data.draftPatch.cc === "string") this.mailCc = data.draftPatch.cc;
          if (typeof data.draftPatch.subject === "string") this.mailSubject = data.draftPatch.subject;
          if (typeof data.draftPatch.markdown === "string") this.mailBody = data.draftPatch.markdown;
          this.updateMailPreview();
        }

        this.mailChatMessages.push({
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply || "Fertig.",
          toolsUsed: data.toolsUsed,
        });
      } catch (err) {
        this.mailChatMessages.push({
          id: `e-${Date.now()}`,
          role: "assistant",
          content: `Fehler: ${err instanceof Error ? err.message : "KI-Anfrage fehlgeschlagen"}`,
        });
      } finally {
        this.mailChatLoading = false;
      }
    },
  };
}
