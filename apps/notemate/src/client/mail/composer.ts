/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { createMarkdownEditor, type MarkdownEditorController } from "@sleipnir/client";
import type { NotemateStore } from "../types.ts";
import { resolveMailAuthToken } from "./auth.ts";
import {
  blobToScaledPngDataUrl,
  ensureMermaidInitialized,
  escapeHtml,
  extractMermaidBlocks,
  renderMarkdownToPaperHtml,
  svgMarkupToPngBase64,
} from "./rendering.ts";

interface MermaidRenderGlobal {
  render: (id: string, code: string) => Promise<{ svg: string }>;
}

const win = globalThis as unknown as {
  mermaid?: MermaidRenderGlobal;
};

/** Mail-Composer, Antworten, Editor-Lifecycle, Mermaid-Diagramme, Formatierung und Versand. */
export function createMailComposerMethods(): Partial<NotemateStore> {
  return {
    startNewMail(this: NotemateStore) {
      this.mailReplyToId = "";
      this.mailReplyToSubject = "";
      this.mailTo = "";
      this.mailCc = "";
      this.mailSubject = "";
      this.mailBody = "";
      this.mailShowComposer = true;
      this.mailMobilePane = "detail";
      this.mailHeadersExpanded = true;
      if (typeof globalThis.innerWidth === "number" && globalThis.innerWidth < 1024) {
        this.mailChatOpen = false;
      }
      this.updateMailPreview();
    },

    replyToSelectedMail(this: NotemateStore) {
      const msg = this.mailSelected;
      if (!msg) return;
      this.mailReplyToId = msg.id;
      this.mailReplyToSubject = msg.subject;
      this.mailTo = msg.from;
      this.mailCc = "";
      this.mailSubject = /^re:/i.test(msg.subject) ? msg.subject : `Re: ${msg.subject}`;
      const quoted = (msg.textBody || msg.snippet || "")
        .split("\n")
        .slice(0, 12)
        .map((line) => `> ${line}`)
        .join("\n");
      this.mailBody = `\n\n${quoted}`;
      this.mailShowComposer = true;
      this.mailMobilePane = "detail";
      this.mailHeadersExpanded = false;
      if (typeof globalThis.innerWidth === "number" && globalThis.innerWidth < 1024) {
        this.mailChatOpen = false;
      }
      this.updateMailPreview();
    },

    openMailMobileList(this: NotemateStore) {
      this.mailMobilePane = "list";
    },

    getMailAsideClass(this: NotemateStore): string {
      return this.mailMobilePane === "list" ? "flex flex-1 min-h-0 lg:flex-initial" : "hidden lg:flex";
    },

    getMailSectionClass(this: NotemateStore): string {
      return this.mailMobilePane === "list" ? "hidden lg:flex" : "flex flex-1 min-h-0";
    },

    showMailEditorPane(this: NotemateStore): boolean {
      const isMobile = typeof globalThis.innerWidth === "number" && globalThis.innerWidth < 1024;
      if (isMobile) {
        return this.mailViewMode !== "preview" && !this.mailChatOpen;
      }
      return this.mailViewMode !== "preview";
    },

    showMailPreviewPane(this: NotemateStore): boolean {
      const isMobile = typeof globalThis.innerWidth === "number" && globalThis.innerWidth < 1024;
      if (isMobile) {
        return this.mailViewMode === "preview" && !this.mailChatOpen;
      }
      if (this.mailViewMode === "preview") return true;
      if (this.mailViewMode === "split") return true;
      return false;
    },

    showMailAiPane(this: NotemateStore): boolean {
      return this.mailChatOpen;
    },

    showMailHeaderFields(this: NotemateStore): boolean {
      const isMobile = typeof globalThis.innerWidth === "number" && globalThis.innerWidth < 1024;
      return !isMobile || this.mailHeadersExpanded;
    },

    toggleMailHeadersExpanded(this: NotemateStore) {
      this.mailHeadersExpanded = !this.mailHeadersExpanded;
    },

    setMailViewMode(this: NotemateStore, mode: "edit" | "split" | "preview") {
      this.mailViewMode = mode;
      const isMobile = typeof globalThis.innerWidth === "number" && globalThis.innerWidth < 1024;
      if (isMobile) {
        this.mailChatOpen = false;
      }
    },

    getMailHeaderSummary(this: NotemateStore): string {
      const target = this.mailTo.trim();
      const subj = this.mailSubject.trim();
      if (target && subj) return `${target} · ${subj}`;
      return target || subj || "Empfänger & Betreff";
    },

    cancelMailReply(this: NotemateStore) {
      this.mailReplyToId = "";
      this.mailReplyToSubject = "";
    },

    initMailEditor(this: NotemateStore, el: HTMLElement) {
      el.innerHTML = "";
      const editor = createMarkdownEditor({
        parent: el,
        value: this.mailBody ?? "",
        placeholder: "E-Mail als GitHub-Flavored Markdown schreiben… (Strg+F Suchen, Alt+Shift+F Formatieren, Bild-Paste)",
        onChange: (val) => {
          if (this.mailBody !== val) {
            this.mailBody = val;
            this.updateMailPreview();
          }
        },
        onFormat: () => {
          void this.formatMailDraft();
        },
        onPaste: (event, controller) => {
          void this.onMailPaste(event, controller);
        },
      });

      this.$watch("mailBody", (next: unknown) => {
        if (typeof next === "string") {
          editor.setValue(next);
        }
      });
    },

    onMailBodyInput(this: NotemateStore) {
      this.updateMailPreview();
    },

    async onMailPaste(this: NotemateStore, event: ClipboardEvent, editor?: MarkdownEditorController) {
      const items = event.clipboardData?.items;
      if (!items) return;
      let imageFile: File | null = null;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          imageFile = items[i].getAsFile();
          if (imageFile) break;
        }
      }
      if (!imageFile) return;

      event.preventDefault();

      try {
        const dataUrl = await blobToScaledPngDataUrl(imageFile);
        this.mailPasteCounter += 1;
        const cid = `paste-${this.mailPasteCounter}@notemate.mail`;
        this.mailPastedImages[cid] = dataUrl;
        const snippet = `![Bild](cid:${cid})`;
        if (editor) {
          editor.insertAtCursor(snippet);
          return;
        }
        const target = event.target as HTMLTextAreaElement | null;
        const start = target?.selectionStart ?? this.mailBody.length;
        const end = target?.selectionEnd ?? this.mailBody.length;
        this.mailBody = this.mailBody.slice(0, start) + snippet + this.mailBody.slice(end);
        this.updateMailPreview();
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Bild-Einfügen fehlgeschlagen");
      }
    },

    updateMailPreview(this: NotemateStore) {
      this.mailRenderedHtml = renderMarkdownToPaperHtml(this.mailBody, this.mailPastedImages);

      if (this._mailMermaidTimer) {
        clearTimeout(this._mailMermaidTimer);
      }
      this._mailMermaidTimer = setTimeout(() => {
        this._mailMermaidTimer = null;
        void this.renderMailMermaidDiagrams();
      }, 140);
    },

    async renderMailMermaidDiagrams(this: NotemateStore) {
      if (!ensureMermaidInitialized() || !win.mermaid) return;
      const container = document.getElementById("mail-paper-preview");
      if (!container) return;

      const slots = container.querySelectorAll<HTMLElement>(".mermaid-slot");
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        const pre = slot.querySelector("pre.mermaid");
        const code = pre?.textContent?.trim();
        if (!code) continue;
        const renderId = `mail-mermaid-${Date.now()}-${i}`;
        try {
          const { svg } = await win.mermaid.render(renderId, code);
          slot.innerHTML = svg;
          slot.classList.remove("border-dashed", "p-2");
        } catch (err) {
          document.getElementById(`d${renderId}`)?.remove();
          const msg = err instanceof Error ? err.message : "Mermaid-Syntaxfehler";
          slot.innerHTML = `<div class="text-xs text-error font-mono p-2">Mermaid-Fehler: ${escapeHtml(msg)}</div>`;
        }
      }
    },

    async formatMailDraft(this: NotemateStore) {
      if (!this.mailBody.trim() || this.mailFormatting) return;
      this.mailFormatting = true;
      try {
        const res = await fetch("./api/mail/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            markdown: this.mailBody,
            subject: this.mailSubject,
          }),
        });
        const data = (await res.json()) as { formattedMarkdown?: string; error?: string };
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        if (typeof data.formattedMarkdown === "string") {
          this.mailBody = data.formattedMarkdown;
          this.updateMailPreview();
          this.showToast("Markdown formatiert");
        }
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Formatierung fehlgeschlagen");
      } finally {
        this.mailFormatting = false;
      }
    },

    async sendMail(this: NotemateStore) {
      if (this.mailSending) return;
      if (!this.mailBody.trim()) {
        this.showToast("Bitte Nachrichtentext eingeben.");
        return;
      }
      if (!this.mailReplyToId && !this.mailTo.trim()) {
        this.showToast("Bitte mindestens einen Empfänger angeben.");
        return;
      }
      if (!this.mailReplyToId && !this.mailSubject.trim()) {
        this.showToast("Bitte Betreff angeben.");
        return;
      }

      this.mailSending = true;
      try {
        const mermaidBlocks = extractMermaidBlocks(this.mailBody);
        const mermaidPngs: Array<{ cid: string; base64Png: string; alt?: string }> = [];

        if (mermaidBlocks.length > 0 && ensureMermaidInitialized() && win.mermaid) {
          const container = document.getElementById("mail-paper-preview");
          for (let i = 0; i < mermaidBlocks.length; i++) {
            let svgMarkup = "";
            const existingSvg = container?.querySelector(`.mermaid-slot[data-mermaid-idx="${i}"] svg`);
            if (existingSvg) {
              svgMarkup = new XMLSerializer().serializeToString(existingSvg);
            } else {
              const { svg } = await win.mermaid.render(`mail-send-mmd-${Date.now()}-${i}`, mermaidBlocks[i]);
              svgMarkup = svg;
            }
            const base64Png = await svgMarkupToPngBase64(svgMarkup);
            mermaidPngs.push({
              cid: `mermaid-${i + 1}@notemate.mail`,
              base64Png,
              alt: `Diagramm ${i + 1}`,
            });
          }
        }

        const cidMatches = [...this.mailBody.matchAll(/!\[([^\]]*)\]\(cid:([^)\s]+)\)/gi)];
        const seenCids = new Set<string>();
        for (const m of cidMatches) {
          const cid = m[2];
          if (seenCids.has(cid)) continue;
          const dataUrl = this.mailPastedImages[cid];
          if (!dataUrl) continue;
          seenCids.add(cid);
          mermaidPngs.push({
            cid,
            base64Png: dataUrl,
            alt: m[1] || "Eingefügtes Bild",
          });
        }

        const accessToken = await resolveMailAuthToken(this);
        const res = await fetch("./api/mail/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            account: this.mailAccount,
            to: this.mailTo,
            cc: this.mailCc,
            subject: this.mailSubject,
            markdown: this.mailBody,
            mermaidPngs,
            ...(this.mailReplyToId ? { replyToMessageId: this.mailReplyToId } : {}),
            ...(accessToken ? { accessToken } : {}),
          }),
        });

        const data = (await res.json()) as { messageId?: string; error?: string };
        if (res.status === 401 && this.mailAccount === "gmail") {
          this.mailGmailToken = "";
        }
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        this.showToast(`E-Mail über ${this.getMailAccountLabel()} gesendet!`);
        this.mailReplyToId = "";
        this.mailReplyToSubject = "";
        this.mailSubject = "";
        this.mailBody = "";
        this.mailPastedImages = {};
        this.updateMailPreview();
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Versand fehlgeschlagen");
      } finally {
        this.mailSending = false;
      }
    },
  };
}
