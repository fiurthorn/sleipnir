/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerSafeHtmlDirective, registerThemeStore } from "@sleipnir/client";
import type { AlpineInstance } from "@sleipnir/client";

interface ModelOption {
  id: string;
  name: string;
  provider?: string;
  providerName?: string;
}

interface ModelGroup {
  id: string;
  label: string;
  models: ModelOption[];
}

interface McpServerInfo {
  id: string;
  name: string;
  url: string;
}

interface PendingQueueState {
  available: boolean;
  count: number;
  items: unknown[];
  error?: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  image?: string;
  toolsUsed?: string[];
}

interface TriageReport {
  count?: number;
  [key: string]: unknown;
}

interface ConfigResponse {
  models?: ModelOption[];
  mcpServers?: McpServerInfo[];
  pendingQueue?: PendingQueueState;
  cronSchedule?: string;
  lastTriageRun?: TriageReport | null;
  googleClientId?: string;
  defaultGmailLabel?: string;
}

interface MarkedRenderer {
  code: (codeObj: string | { text?: string; lang?: string }) => string;
}

interface MarkedGlobal {
  Renderer: new () => MarkedRenderer;
  setOptions: (opts: { renderer: MarkedRenderer; breaks: boolean; gfm: boolean }) => void;
  parse: (text: string, opts?: { async?: boolean }) => string | Promise<string>;
}

interface HljsGlobal {
  getLanguage: (lang: string) => unknown;
  highlight: (text: string, opts: { language: string }) => { value: string };
  highlightAuto: (text: string) => { value: string };
}

interface GoogleTokenResponse {
  error?: string;
  error_description?: string;
  access_token?: string;
}

interface GoogleOAuth2Global {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (resp: GoogleTokenResponse) => void;
    error_callback: (err: { message?: string }) => void;
  }) => { requestAccessToken: (opts: { prompt: string }) => void };
}

interface PersistChain<T> {
  using: (storage: Storage) => { as: (key: string) => T };
  as: (key: string) => T;
}

interface AgentmateAlpineContext {
  $persist: <T>(initial: T) => PersistChain<T>;
  $nextTick: (cb: () => void) => void;
  $refs: { chatInput?: HTMLTextAreaElement };
}

interface AgentmateStore {
  tab: "triage" | "chat";
  models: ModelOption[];
  mcpServers: McpServerInfo[];
  pendingQueue: PendingQueueState;
  selectedModel: string;
  cronSchedule: string;
  lastTriageRun: TriageReport | null;
  triageLoading: boolean;
  triageError: string;
  triageNotice: string;
  googleClientId: string;
  gmailLabel: string;
  gmailAccessToken: string;
  gmailLoading: boolean;
  chatMessages: ChatMessage[];
  chatInput: string;
  attachedImage: string | null;
  chatLoading: boolean;
  copiedIdx: number;
  init(): void;
  readonly modelGroups: ModelGroup[];
  setTabTriage(): void;
  setTabChat(): void;
  refreshConfig(): Promise<void>;
  runTriageNow(): Promise<void>;
  requestGoogleAccessToken(): Promise<string>;
  importFromGmail(): Promise<void>;
  renderMarkdown(text: string): string;
  scrollToBottom(): void;
  clearChat(): void;
  copyMessage(idx: number): Promise<void>;
  sendQuickPrompt(text: string): void;
  onDragOver(event: DragEvent): void;
  handleFileSelect(event: Event): void;
  handlePaste(event: ClipboardEvent): void;
  handleDrop(event: DragEvent): void;
  clearAttachedImage(): void;
  processImageFile(file: File): void;
  onChatKeydown(event: KeyboardEvent): void;
  autoResizeChatInput(el: HTMLTextAreaElement | null): void;
  sendChat(event?: Event): Promise<void>;
}

const win = globalThis as unknown as {
  Alpine?: AlpineInstance;
  marked?: MarkedGlobal;
  hljs?: HljsGlobal;
  google?: { accounts?: { oauth2?: GoogleOAuth2Global } };
};

function configureMarked(): void {
  if (!win.marked) return;
  const renderer = new win.marked.Renderer();
  renderer.code = function (codeObj) {
    const text = typeof codeObj === "string" ? codeObj : (codeObj.text || "");
    const lang = typeof codeObj === "string" ? "" : (codeObj.lang || "");
    let highlighted = text;
    if (win.hljs) {
      try {
        highlighted = lang && win.hljs.getLanguage(lang) ? win.hljs.highlight(text, { language: lang }).value : win.hljs.highlightAuto(text).value;
      } catch {
        // Fallback to plain escaped text
      }
    }
    const langLabel = lang ? `<span class="text-[10px] uppercase tracking-wider opacity-60">${lang}</span>` : "";
    return `<div class="not-prose my-2 rounded-lg overflow-hidden border border-base-content/15 bg-base-300/60">
      ${langLabel ? `<div class="px-3 py-1 border-b border-base-content/10 bg-base-200/70">${langLabel}</div>` : ""}
      <pre class="p-3 overflow-x-auto text-xs leading-relaxed"><code>${highlighted}</code></pre>
    </div>`;
  };
  win.marked.setOptions({
    renderer,
    breaks: true,
    gfm: true,
  });
}

document.addEventListener("alpine:init", () => {
  configureMarked();
  const Alpine = win.Alpine;
  if (!Alpine) return;

  registerThemeStore(Alpine);
  registerDialogSystem(Alpine);
  registerMateSwitcher(Alpine);
  registerSafeHtmlDirective(Alpine);

  Alpine.data("agentmate", function (this: AgentmateAlpineContext): AgentmateStore {
    const store: AgentmateStore & ThisType<AgentmateStore & AgentmateAlpineContext> = {
      tab: this.$persist<"triage" | "chat">("triage").using(sessionStorage).as("agentmate_tab_v1"),
      models: [],
      mcpServers: [],
      pendingQueue: { available: true, count: 0, items: [], error: "" },
      selectedModel: this.$persist("").as("agentmate_model_v1"),
      cronSchedule: "0 3 * * *",
      lastTriageRun: null,
      triageLoading: false,
      triageError: "",
      triageNotice: "",
      googleClientId: "",
      gmailLabel: localStorage.getItem("agentmate_gmail_label_v1") || "ScanMate",
      gmailAccessToken: "",
      gmailLoading: false,
      chatMessages: this.$persist<ChatMessage[]>([]).as("agentmate_chat_v1"),
      chatInput: "",
      attachedImage: null,
      chatLoading: false,
      copiedIdx: -1,

      init() {
        this.refreshConfig();
        if (this.tab === "chat") {
          this.scrollToBottom();
        }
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

      setTabTriage() {
        this.tab = "triage";
      },

      setTabChat() {
        this.tab = "chat";
        this.$nextTick(() => {
          this.scrollToBottom();
          this.$refs?.chatInput?.focus();
        });
      },

      async refreshConfig() {
        try {
          const res = await fetch("./api/config");
          if (!res.ok) return;
          const data = (await res.json()) as ConfigResponse;
          this.models = data.models || [];
          this.mcpServers = data.mcpServers || [];
          this.pendingQueue = data.pendingQueue || { available: false, count: 0, items: [] };
          this.cronSchedule = data.cronSchedule || "0 3 * * *";
          this.lastTriageRun = data.lastTriageRun || null;
          this.googleClientId = data.googleClientId || "";
          if (!localStorage.getItem("agentmate_gmail_label_v1") && data.defaultGmailLabel) {
            this.gmailLabel = data.defaultGmailLabel;
          }
          if (!this.selectedModel && this.models.length > 0) {
            this.selectedModel = this.models[0].id;
          }
        } catch (err) {
          console.error("Failed to load agentmate config:", err);
        }
      },

      async runTriageNow() {
        this.triageLoading = true;
        this.triageError = "";
        this.triageNotice = "";

        try {
          const res = await fetch("./api/triage", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: this.selectedModel || undefined,
            }),
          });
          const data = (await res.json()) as {
            pendingQueue?: PendingQueueState;
            error?: string;
            report?: TriageReport;
          };
          if (data.pendingQueue) {
            this.pendingQueue = data.pendingQueue;
          }
          if (!res.ok) {
            this.triageError = data.error || "Triage fehlgeschlagen";
            return;
          }
          this.lastTriageRun = data.report || null;
          if (this.lastTriageRun && this.lastTriageRun.count === 0) {
            this.triageNotice = "Keine offenen Scans in der ScanMate-Inbox.";
          }
        } catch (err) {
          this.triageError = err instanceof Error ? err.message : "Netzwerkfehler";
        } finally {
          this.triageLoading = false;
        }
      },

      requestGoogleAccessToken() {
        return new Promise((resolve, reject) => {
          const oauth2 = win.google?.accounts?.oauth2;
          if (!oauth2) {
            reject(new Error("Google Identity Services nicht geladen (Adblocker oder offline?)."));
            return;
          }
          const client = oauth2.initTokenClient({
            client_id: this.googleClientId,
            scope: "https://www.googleapis.com/auth/gmail.modify",
            callback: (resp) => {
              if (resp.error || !resp.access_token) {
                reject(new Error(resp.error_description || resp.error || "Kein Access-Token erhalten."));
                return;
              }
              this.gmailAccessToken = resp.access_token;
              resolve(resp.access_token);
            },
            error_callback: (err) => {
              reject(new Error(err?.message || "Google-Anmeldung abgebrochen."));
            },
          });
          client.requestAccessToken({ prompt: "" });
        });
      },

      async importFromGmail() {
        const labelName = (this.gmailLabel || "").trim();
        if (!labelName) {
          this.triageError = "Bitte ein Gmail-Label angeben.";
          return;
        }
        localStorage.setItem("agentmate_gmail_label_v1", labelName);
        this.gmailLoading = true;
        this.triageError = "";
        this.triageNotice = "";

        try {
          const token = this.gmailAccessToken || (await this.requestGoogleAccessToken());
          let res = await fetch("./api/gmail/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accessToken: token,
              labelName,
              model: this.selectedModel || undefined,
              runTriage: true,
            }),
          });

          // Falls Token abgelaufen, einmalig neu anfordern
          if (res.status === 400) {
            const errData = (await res.clone().json().catch(() => ({}))) as { error?: string };
            if (typeof errData.error === "string" && errData.error.includes("Access-Token")) {
              this.gmailAccessToken = "";
              const freshToken = await this.requestGoogleAccessToken();
              res = await fetch("./api/gmail/import", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  accessToken: freshToken,
                  labelName,
                  model: this.selectedModel || undefined,
                  runTriage: true,
                }),
              });
            }
          }

          const data = (await res.json()) as {
            pendingQueue?: PendingQueueState;
            error?: string;
            triageReport?: TriageReport;
            labelName?: string;
            scannedMessages?: number;
            enqueuedAttachments?: number;
            unlabeledMessages?: number;
          };
          if (data.pendingQueue) {
            this.pendingQueue = data.pendingQueue;
          }
          if (!res.ok) {
            this.triageError = data.error || "Gmail-Import fehlgeschlagen";
            return;
          }
          if (data.triageReport) {
            this.lastTriageRun = data.triageReport;
          }
          this.triageNotice =
            `Gmail '${data.labelName}': ${data.scannedMessages} E-Mail(s) geprüft, ${data.enqueuedAttachments} Anhang/Anhänge importiert, ${data.unlabeledMessages} Label entfernt.`;
        } catch (err) {
          this.triageError = err instanceof Error ? err.message : "Gmail-Import fehlgeschlagen";
        } finally {
          this.gmailLoading = false;
        }
      },

      renderMarkdown(text) {
        if (!text) return "";
        try {
          if (win.marked?.parse) {
            const parsed = win.marked.parse(text, { async: false });
            if (typeof parsed === "string") return parsed;
          }
        } catch (err) {
          console.warn("Markdown parse failed:", err);
        }
        const div = document.createElement("div");
        div.textContent = text;
        return div.innerHTML.replace(/\n/g, "<br>");
      },

      scrollToBottom() {
        this.$nextTick(() => {
          const el = document.getElementById("agent-chat-thread");
          if (el) el.scrollTop = el.scrollHeight;
        });
      },

      clearChat() {
        this.chatMessages = [];
        this.copiedIdx = -1;
      },

      async copyMessage(idx) {
        const msg = this.chatMessages[idx];
        if (!msg || !msg.content) return;
        try {
          await navigator.clipboard.writeText(msg.content);
          this.copiedIdx = idx;
          setTimeout(() => {
            if (this.copiedIdx === idx) this.copiedIdx = -1;
          }, 1600);
        } catch (err) {
          console.warn("Copy failed:", err);
        }
      },

      sendQuickPrompt(text) {
        this.chatInput = text;
        void this.sendChat();
      },

      onDragOver(event) {
        event?.preventDefault?.();
      },

      handleFileSelect(event) {
        const target = event?.target as HTMLInputElement | null;
        const file = target?.files?.[0];
        if (file) this.processImageFile(file);
        if (target) target.value = "";
      },

      handlePaste(event) {
        const items = event?.clipboardData?.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.startsWith("image/")) {
            const file = items[i].getAsFile();
            if (file) {
              event.preventDefault();
              this.processImageFile(file);
              return;
            }
          }
        }
      },

      handleDrop(event) {
        event?.preventDefault?.();
        const file = event?.dataTransfer?.files?.[0];
        if (file && file.type.startsWith("image/")) {
          this.processImageFile(file);
        }
      },

      clearAttachedImage() {
        this.attachedImage = null;
      },

      processImageFile(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
          const src = e.target?.result;
          if (typeof src !== "string") return;
          const img = new Image();
          img.onload = () => {
            const MAX_DIM = 1600;
            let width = img.width;
            let height = img.height;
            if (width > MAX_DIM || height > MAX_DIM) {
              if (width > height) {
                height = Math.round((height * MAX_DIM) / width);
                width = MAX_DIM;
              } else {
                width = Math.round((width * MAX_DIM) / height);
                height = MAX_DIM;
              }
            }
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;
            ctx.drawImage(img, 0, 0, width, height);
            this.attachedImage = canvas.toDataURL("image/jpeg", 0.85);
          };
          img.src = src;
        };
        reader.readAsDataURL(file);
      },

      onChatKeydown(event) {
        if (!event || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        const isMobileTouch = typeof window !== "undefined" && (
          (typeof globalThis.matchMedia === "function" && globalThis.matchMedia("(pointer: coarse)").matches) ||
          (navigator.maxTouchPoints > 0 && globalThis.innerWidth < 768)
        );
        if (isMobileTouch && !event.ctrlKey && !event.metaKey) return;
        event.preventDefault?.();
        void this.sendChat();
      },

      autoResizeChatInput(el) {
        if (!el) return;
        el.style.height = "auto";
        el.style.height = Math.min(el.scrollHeight, 144) + "px";
      },

      async sendChat(event) {
        event?.preventDefault?.();
        const text = this.chatInput.trim();
        const image = this.attachedImage;
        if ((!text && !image) || this.chatLoading) return;

        this.chatMessages.push({
          role: "user",
          content: text || "Bitte analysiere dieses Bild.",
          image: image || undefined,
        });
        this.chatInput = "";
        this.attachedImage = null;
        if (this.$refs?.chatInput) {
          this.$refs.chatInput.style.height = "auto";
        }
        this.chatLoading = true;
        this.scrollToBottom();

        try {
          const recentMessages = this.chatMessages.slice(-12);
          let latestImgIdx = -1;
          for (let i = recentMessages.length - 1; i >= 0; i--) {
            if (recentMessages[i].image) {
              latestImgIdx = i;
              break;
            }
          }
          const payloadMessages = recentMessages.map((m, i) => ({
            role: m.role,
            content: m.content,
            image: i === latestImgIdx ? m.image : undefined,
          }));
          const res = await fetch("./api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: this.selectedModel || undefined,
              messages: payloadMessages,
            }),
          });
          const data = (await res.json()) as {
            error?: string;
            reply?: string;
            toolsUsed?: string[];
          };
          if (!res.ok) {
            this.chatMessages.push({
              role: "assistant",
              content: "Fehler: " + (data.error || "Unbekannter Fehler"),
            });
            return;
          }
          this.chatMessages.push({
            role: "assistant",
            content: data.reply || "",
            toolsUsed: data.toolsUsed || [],
          });
        } catch (err) {
          this.chatMessages.push({
            role: "assistant",
            content: "Netzwerkfehler: " + (err instanceof Error ? err.message : "Unbekannt"),
          });
        } finally {
          this.chatLoading = false;
          this.scrollToBottom();
          this.$nextTick(() => {
            this.$refs?.chatInput?.focus();
          });
        }
      },
    };
    return store;
  });
});
