/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { createMarkdownEditor, type MarkdownEditorController, showLoading } from "@sleipnir/client";
import type { MailAccountStatusItem, MailAiModelGroupItem, MailChatMessageItem, MailDetailItem, MailSummaryItem, NotemateStore } from "./types.ts";

interface MarkedGlobal {
  parse: (text: string, opts?: { gfm?: boolean; async?: boolean }) => string | Promise<string>;
}

const MAIL_READER_HEAD_INJECTION = '<meta name="color-scheme" content="light only">' +
  '<base target="_blank">' +
  "<style>:root{color-scheme:light only !important;}html,body{background-color:#ffffff;color:#1e242b;}</style>";

/**
 * Normalisiert fremdes E-Mail-HTML für den weißen Papier-Reader-Iframe:
 * erzwingt Light-Color-Scheme (verhindert schwarzen Iframe-Canvas bei Dark-OS),
 * deaktiviert Dark-Mode-Media-Queries der Mail, entfernt fehlerhafte viewport-Metas
 * und setzt `<base target="_blank">` für Links.
 */
function prepareMailReaderHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) {
    return "";
  }

  let html = rawHtml
    .replace(/<meta\b[^>]*\bname\s*=\s*["']?(?:color-scheme|supported-color-schemes|viewport)["']?[^>]*>/gi, "")
    .replace(/@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)/gi, "@media not all and (prefers-color-scheme: dark)");

  if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(/<head\b[^>]*>/i, (match) => `${match}${MAIL_READER_HEAD_INJECTION}`);
    return html;
  }

  if (/<html\b[^>]*>/i.test(html)) {
    html = html.replace(/<html\b[^>]*>/i, (match) => `${match}<head>${MAIL_READER_HEAD_INJECTION}</head>`);
    return html;
  }

  return `<!DOCTYPE html><html><head>${MAIL_READER_HEAD_INJECTION}</head><body>${html}</body></html>`;
}

interface MermaidGlobal {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, text: string) => Promise<{ svg: string }>;
}

interface GoogleOAuth2Global {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
}

const win = globalThis as unknown as {
  marked?: MarkedGlobal;
  mermaid?: MermaidGlobal;
  google?: { accounts?: { oauth2?: GoogleOAuth2Global } };
};

function requestGoogleAccessToken(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const oauth2 = win.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error("Google Identity Services nicht geladen (Adblocker oder offline?)."));
      return;
    }
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/gmail.modify",
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || "Kein Access-Token erhalten."));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err?.message || "Google-Anmeldung abgebrochen."));
      },
    });
    client.requestAccessToken({ prompt: "" });
  });
}

async function resolveMailAuthToken(store: NotemateStore): Promise<string | undefined> {
  if (store.mailAccount !== "gmail") {
    return undefined;
  }
  const existing = store.mailGmailToken.trim();
  if (existing) {
    return existing;
  }
  if (!store.mailGoogleClientId) {
    return undefined;
  }
  const token = await requestGoogleAccessToken(store.mailGoogleClientId);
  store.mailGmailToken = token;
  void store.refreshMailStatus();
  return token;
}

let mermaidInitialized = false;

function ensureMermaidInitialized(): boolean {
  if (!win.mermaid) return false;
  if (!mermaidInitialized) {
    win.mermaid.initialize({
      startOnLoad: false,
      theme: "neutral",
      securityLevel: "strict",
      suppressErrorRendering: true,
      flowchart: { htmlLabels: false },
    });
    mermaidInitialized = true;
  }
  return true;
}

const FONT_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO = "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace";

const PAPER_TAG_STYLES: Record<string, string> = {
  h1:
    `font-family: Georgia, 'Times New Roman', serif; font-size: 24px; line-height: 1.3; font-weight: 700; color: #1e242b; margin: 0 0 16px 0; padding-bottom: 8px; border-bottom: 2px solid #c85a32;`,
  h2: `font-family: Georgia, 'Times New Roman', serif; font-size: 19px; line-height: 1.35; font-weight: 700; color: #1e242b; margin: 24px 0 12px 0;`,
  h3: `font-family: ${FONT_SANS}; font-size: 16px; line-height: 1.4; font-weight: 700; color: #1e242b; margin: 20px 0 8px 0;`,
  h4: `font-family: ${FONT_SANS}; font-size: 15px; line-height: 1.4; font-weight: 700; color: #4c566a; margin: 16px 0 8px 0;`,
  p: `margin: 0 0 18px 0; color: #1e242b; font-size: 15px; line-height: 1.65;`,
  a: `color: #5e81ac; text-decoration: underline;`,
  ul: `margin: 0 0 18px 0; padding-left: 22px; color: #1e242b; list-style-type: disc;`,
  ol: `margin: 0 0 18px 0; padding-left: 22px; color: #1e242b; list-style-type: decimal;`,
  li: `margin: 0 0 6px 0; line-height: 1.55;`,
  blockquote: `margin: 20px 0; padding: 10px 14px; border-left: 3px solid #c85a32; background-color: #f3f5f8; color: #4c566a; font-style: italic;`,
  pre:
    `margin: 20px 0; padding: 14px 16px; background-color: #f3f5f8; border: 1px solid #d8dee9; border-radius: 8px; font-family: ${FONT_MONO}; font-size: 13px; line-height: 1.5; color: #1e242b; white-space: pre-wrap; word-break: break-word; overflow-x: auto;`,
  code: `font-family: ${FONT_MONO}; font-size: 13px; background-color: #eceff4; color: #1e242b; padding: 1px 4px; border-radius: 3px;`,
  table: `width: 100%; border-collapse: collapse; margin: 0; font-size: 14px;`,
  th:
    `border-bottom: 2px solid #c85a32; border-right: 1px solid #d8dee9; background-color: #eceff4; padding: 10px 12px; text-align: left; font-weight: 700; color: #1e242b;`,
  td: `border-top: 1px solid #d8dee9; border-right: 1px solid #d8dee9; padding: 9px 12px; text-align: left; color: #1e242b; vertical-align: top;`,
  hr: `border: 0; border-top: 1px solid #d8dee9; margin: 22px 0;`,
  img: `display: block; max-width: 100%; height: auto; border: 0; margin: 18px 0; border-radius: 6px;`,
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function applyPaperInlineStyles(rawHtml: string): string {
  const styled = rawHtml.replace(/<(h1|h2|h3|h4|p|a|ul|ol|li|blockquote|pre|code|table|th|td|hr|img)(\s[^>]*)?>/gi, (match, tagName, attrs = "") => {
    const tag = String(tagName).toLowerCase();
    if (tag === "pre" && /class=["'][^"']*mermaid/i.test(attrs)) {
      return match;
    }
    let style = PAPER_TAG_STYLES[tag];
    if (!style) return match;
    if (tag === "th" || tag === "td") {
      const alignMatch = /\salign=(["'])(left|center|right)\1/i.exec(attrs);
      if (alignMatch) {
        style = style.replace(/text-align:\s*left;/i, `text-align: ${alignMatch[2].toLowerCase()};`);
      }
    }
    const existingStyleMatch = /\sstyle=(["'])([\s\S]*?)\1/i.exec(attrs);
    if (existingStyleMatch) {
      const merged = `${style} ${existingStyleMatch[2]}`.trim();
      const updatedAttrs = attrs.replace(existingStyleMatch[0], ` style="${escapeHtml(merged)}"`);
      return `<${tag}${updatedAttrs}>`;
    }
    return `<${tag}${attrs} style="${escapeHtml(style)}">`;
  });

  const withZebra = styled.replace(/<tbody>([\s\S]*?)<\/tbody>/gi, (_m, bodyContent: string) => {
    let rowIdx = 0;
    const striped = bodyContent.replace(/<tr>([\s\S]*?)<\/tr>/gi, (rowMatch, rowInner: string) => {
      const isEven = rowIdx % 2 === 1;
      rowIdx++;
      if (!isEven) return rowMatch;
      const updatedCells = rowInner.replace(/<td(\s[^>]*)style="([^"]*)"/gi, '<td$1style="$2 background-color: #f3f5f8;"');
      return `<tr>${updatedCells}</tr>`;
    });
    return `<tbody>${striped}</tbody>`;
  });

  const withTableWrapper = withZebra
    .replace(/<table(\s[^>]*)?>/gi, '<div style="margin: 22px 0; border: 1px solid #d8dee9; border-radius: 8px; overflow: hidden;"><table$1>')
    .replace(/<\/table>/gi, "</table></div>");

  return withTableWrapper.replace(
    /<pre([^>]*)><code([^>]*)style="[^"]*"([^>]*)>/gi,
    `<pre$1><code$2style="font-family: ${FONT_MONO}; font-size: 13px; background-color: transparent; color: #1e242b; padding: 0;"$3>`,
  );
}

function extractMermaidBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  const regex = /```mermaid\s*\r?\n([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    blocks.push(match[1].trim());
  }
  return blocks;
}

function renderMarkdownToPaperHtml(markdown: string, pastedImages: Record<string, string> = {}): string {
  if (!markdown.trim()) {
    return `<p style="margin: 0; color: #9ca3af; font-style: italic;">Vorschau erscheint hier beim Tippen…</p>`;
  }

  let idx = 0;
  const preprocessed = markdown.replace(/```mermaid\s*\r?\n([\s\S]*?)```/gi, (_full, code: string) => {
    const currentIdx = idx++;
    return `\n<div class="mermaid-slot my-4 p-2 border border-dashed border-[#d8dee9] bg-[#f3f5f8]" data-mermaid-idx="${currentIdx}"><pre class="mermaid">${
      escapeHtml(code.trim())
    }</pre></div>\n`;
  });

  let html = "";
  if (win.marked?.parse) {
    const parsed = win.marked.parse(preprocessed, { gfm: true, async: false });
    html = typeof parsed === "string" ? parsed : escapeHtml(markdown).replace(/\n/g, "<br>");
  } else {
    html = escapeHtml(markdown).replace(/\n/g, "<br>");
  }

  const withImages = html.replace(/src=(["'])cid:([^"']+)\1/gi, (full, quote: string, cid: string) => {
    const dataUrl = pastedImages[cid];
    return dataUrl ? `src=${quote}${dataUrl}${quote}` : full;
  });

  return applyPaperInlineStyles(withImages);
}

async function blobToScaledPngDataUrl(blob: Blob, maxWidth = 1200): Promise<string> {
  const bitmapUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Eingefügtes Bild konnte nicht dekodiert werden"));
      el.src = bitmapUrl;
    });
    const ratio = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * ratio));
    const height = Math.max(1, Math.round(img.naturalHeight * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas-Kontext nicht verfügbar");
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

async function svgMarkupToPngBase64(svgMarkup: string): Promise<string> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, "image/svg+xml");
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.tagName.toLowerCase() !== "svg") {
    throw new Error("Ungültiges SVG");
  }

  const viewBox = svgEl.getAttribute("viewBox");
  const rawWidthAttr = svgEl.getAttribute("width") || "";
  const rawHeightAttr = svgEl.getAttribute("height") || "";
  let width = rawWidthAttr.includes("%") ? 0 : Number.parseFloat(rawWidthAttr);
  let height = rawHeightAttr.includes("%") ? 0 : Number.parseFloat(rawHeightAttr);

  if ((!width || !height) && viewBox) {
    const parts = viewBox.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      width = parts[2];
      height = parts[3];
    }
  }

  if (!width || !Number.isFinite(width)) width = 640;
  if (!height || !Number.isFinite(height)) height = 360;

  svgEl.setAttribute("width", String(width));
  svgEl.setAttribute("height", String(height));
  if (!svgEl.getAttribute("xmlns")) {
    svgEl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }

  const serialized = new XMLSerializer().serializeToString(svgEl);
  const bytes = new TextEncoder().encode(serialized);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const dataUrl = `data:image/svg+xml;base64,${btoa(binary)}`;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("SVG konnte nicht als Bild geladen werden"));
    el.src = dataUrl;
  });

  const scale = 1.5;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas-Kontext nicht verfügbar");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL("image/png");
}

export function createMailMethods(): Partial<NotemateStore> {
  return {
    getMailAccountLabel(this: NotemateStore): string {
      return this.mailAccount === "gmail" ? "Gmail" : "IONOS";
    },

    async refreshMailStatus(this: NotemateStore) {
      try {
        const headers: Record<string, string> = {};
        if (this.mailGmailToken.trim()) {
          headers["Authorization"] = `Bearer ${this.mailGmailToken.trim()}`;
        }
        const res = await fetch("./api/mail/status", { headers });
        if (!res.ok) return;
        const data = (await res.json()) as { accounts?: MailAccountStatusItem[]; googleClientId?: string };
        this.mailAccountsStatus = data.accounts ?? [];
        if (typeof data.googleClientId === "string") {
          this.mailGoogleClientId = data.googleClientId;
        }
        if (this.mailChatOpen && this.mailChatModels.length === 0) {
          void this.loadMailAiModels();
        }
      } catch {
        // ignore status fetch error
      }
    },

    async connectGmail(this: NotemateStore) {
      if (!this.mailGoogleClientId) {
        this.showToast("GOOGLE_CLIENT_ID ist auf dem Server nicht konfiguriert.");
        return;
      }
      this.mailGoogleLoading = true;
      try {
        const token = await requestGoogleAccessToken(this.mailGoogleClientId);
        this.mailGmailToken = token;
        await this.refreshMailStatus();
        this.showToast("Mit Google verbunden.");
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Google-Anmeldung fehlgeschlagen");
      } finally {
        this.mailGoogleLoading = false;
      }
    },

    async disconnectGmail(this: NotemateStore) {
      this.mailGmailToken = "";
      this.mailMessages = [];
      sessionStorage.removeItem("notemate_mail_messages_v1_gmail");
      this.mailSelected = null;
      await this.refreshMailStatus();
    },

    async switchMailAccount(this: NotemateStore, account: "ionos" | "gmail") {
      this.mailAccount = account;
      this.mailSelected = null;
      try {
        this.mailQuery = sessionStorage.getItem(`notemate_mail_query_v1_${account}`) || "";
        const raw = sessionStorage.getItem(`notemate_mail_messages_v1_${account}`);
        const parsed = raw ? JSON.parse(raw) : [];
        this.mailMessages = Array.isArray(parsed) ? (parsed as MailSummaryItem[]) : [];
      } catch {
        this.mailQuery = "";
        this.mailMessages = [];
      }
      await this.refreshMailStatus();
    },

    onMailSearchSubmit(this: NotemateStore, event?: Event) {
      event?.preventDefault?.();
      void this.searchMails();
    },

    async searchMails(this: NotemateStore) {
      this.mailSearchLoading = true;
      try {
        const accessToken = await resolveMailAuthToken(this);
        const res = await fetch("./api/mail/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            account: this.mailAccount,
            query: this.mailQuery,
            limit: 20,
            ...(accessToken ? { accessToken } : {}),
          }),
        });
        const data = (await res.json()) as { messages?: MailSummaryItem[]; error?: string };
        if (res.status === 401 && this.mailAccount === "gmail") {
          this.mailGmailToken = "";
        }
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        this.mailMessages = data.messages ?? [];
        try {
          sessionStorage.setItem(`notemate_mail_query_v1_${this.mailAccount}`, this.mailQuery);
          sessionStorage.setItem(`notemate_mail_messages_v1_${this.mailAccount}`, JSON.stringify(this.mailMessages));
        } catch {
          // ignore storage quota errors
        }
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Postfach-Suche fehlgeschlagen");
      } finally {
        this.mailSearchLoading = false;
      }
    },

    async openMail(this: NotemateStore, id: string) {
      if (!id) return;
      this.mailReadLoading = true;
      const done = showLoading();
      try {
        const accessToken = await resolveMailAuthToken(this);
        const res = await fetch("./api/mail/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            account: this.mailAccount,
            id,
            ...(accessToken ? { accessToken } : {}),
          }),
        });
        const data = (await res.json()) as { message?: MailDetailItem; error?: string };
        if (res.status === 401 && this.mailAccount === "gmail") {
          this.mailGmailToken = "";
        }
        if (!res.ok || !data.message) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        this.mailSelected = data.message;
        this.mailReadFormat = data.message.htmlBody ? "html" : "text";
        this.mailShowComposer = false;
        this.mailMobilePane = "detail";
        const frame = document.getElementById("mail-reader-html-frame") as HTMLIFrameElement | null;
        if (frame && data.message.htmlBody) {
          await new Promise<void>((resolve) => {
            const finish = () => {
              clearTimeout(fallbackTimer);
              resolve();
            };
            const fallbackTimer = setTimeout(finish, 4_000);
            frame.addEventListener("load", finish, { once: true });
            frame.addEventListener("error", finish, { once: true });
            frame.srcdoc = prepareMailReaderHtml(data.message?.htmlBody ?? "");
          });
        } else if (frame) {
          frame.srcdoc = "";
        }
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Mail konnte nicht geladen werden");
      } finally {
        this.mailReadLoading = false;
        done();
      }
    },

    setMailReadFormat(this: NotemateStore, mode: "html" | "text") {
      this.mailReadFormat = mode;
    },

    showMailReadHtml(this: NotemateStore) {
      this.mailReadFormat = "html";
    },

    showMailReadText(this: NotemateStore) {
      this.mailReadFormat = "text";
    },

    getMailHasHtml(this: NotemateStore): boolean {
      return Boolean(this.mailSelected?.htmlBody);
    },

    isMailReadHtml(this: NotemateStore): boolean {
      return this.mailReadFormat === "html" && Boolean(this.mailSelected?.htmlBody);
    },

    isMailReadText(this: NotemateStore): boolean {
      return !this.isMailReadHtml();
    },

    getMailHtmlTabClass(this: NotemateStore): string {
      return this.isMailReadHtml() ? "btn-neutral font-medium" : "btn-ghost";
    },

    getMailTextTabClass(this: NotemateStore): string {
      return this.isMailReadText() ? "btn-neutral font-medium" : "btn-ghost";
    },

    showMailReader(this: NotemateStore): boolean {
      return !this.mailShowComposer && Boolean(this.mailSelected);
    },

    showMailComposerPane(this: NotemateStore): boolean {
      return this.mailShowComposer || !this.mailSelected;
    },

    getMailHtmlBody(this: NotemateStore): string {
      return this.mailSelected?.htmlBody || "";
    },

    getMailTextBody(this: NotemateStore): string {
      return this.mailSelected?.textBody || this.mailSelected?.snippet || "(Kein Textinhalt)";
    },

    isMailGmail(this: NotemateStore): boolean {
      return this.mailAccount === "gmail";
    },

    getMailQueueLabel(this: NotemateStore): string {
      return this.mailAccount === "gmail" ? "ScanMate" : "Queue";
    },

    async runMailMarkRead(this: NotemateStore) {
      await this.runMailAction("markRead");
    },

    async runMailArchive(this: NotemateStore) {
      await this.runMailAction("archive");
    },

    async runMailScanmateQueue(this: NotemateStore) {
      await this.runMailAction("scanmateQueue");
    },

    async runMailDelete(this: NotemateStore) {
      await this.runMailAction("delete");
    },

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

    async runMailAction(this: NotemateStore, action: "delete" | "markRead" | "archive" | "scanmateQueue") {
      if (!this.mailSelected || this.mailActionLoading) return;
      const targetId = this.mailSelected.id;
      const folder = this.mailSelected.folder;

      this.mailActionLoading = true;
      try {
        const accessToken = await resolveMailAuthToken(this);
        const res = await fetch("./api/mail/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            account: this.mailAccount,
            id: targetId,
            action,
            ...(folder ? { folder } : {}),
            ...(accessToken ? { accessToken } : {}),
          }),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (res.status === 401 && this.mailAccount === "gmail") {
          this.mailGmailToken = "";
        }
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        if (action === "markRead") {
          if (this.mailSelected) {
            this.mailSelected.unread = false;
          }
          this.mailMessages = this.mailMessages.map((m) => (m.id === targetId ? { ...m, unread: false } : m));
        } else if (action === "delete" || action === "archive") {
          this.mailMessages = this.mailMessages.filter((m) => m.id !== targetId);
          this.mailSelected = null;
          this.mailMobilePane = "list";
          const frame = document.getElementById("mail-reader-html-frame") as HTMLIFrameElement | null;
          if (frame) {
            frame.srcdoc = "";
          }
        }
        try {
          sessionStorage.setItem(`notemate_mail_messages_v1_${this.mailAccount}`, JSON.stringify(this.mailMessages));
        } catch {
          // ignore storage quota errors
        }

        this.showToast(data.message || "Aktion ausgeführt.");
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Aktion fehlgeschlagen");
      } finally {
        this.mailActionLoading = false;
      }
    },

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
