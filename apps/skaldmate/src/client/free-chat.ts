/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { AlpineInstance } from "@sleipnir/client";

export type SkaldAppMode = "skald" | "chat";

const APP_MODE_STORAGE_KEY = "skaldmate_app_mode_v1";

interface ModelOption {
  id: string;
  name: string;
  provider: string;
  providerName?: string;
  type: "text" | "image";
}

interface ProviderInfo {
  id: string;
  name: string;
}

interface ModelGroup {
  id: string;
  label: string;
  models: ModelOption[];
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  type: "text" | "image" | "multimodal";
  imageUrl?: string | null;
  loading?: boolean;
  error?: string;
  timestamp: number;
}

interface ChatSession {
  id: string;
  title: string;
  model: string;
  createdAt: number;
  messages: ChatMessage[];
}

interface MarkedGlobal {
  use: (ext: {
    renderer: {
      code: (arg: { text: string; lang?: string }) => string;
    };
  }) => void;
  parse: (text: string, opts?: { async?: boolean }) => string | Promise<string>;
}

interface HljsGlobal {
  getLanguage: (lang: string) => unknown;
  highlight: (text: string, opts: { language: string; ignoreIllegals?: boolean }) => { value: string };
  highlightAuto: (text: string) => { value: string };
}

interface PersistChain<T> {
  as: (key: string) => T;
}

interface FreeChatAlpineInstance extends AlpineInstance {
  $persist: <T>(initial: T) => PersistChain<T>;
}

interface SkaldAppStore {
  mode: SkaldAppMode;
  setMode(nextMode: SkaldAppMode): void;
}

interface FreeChatAlpineMagics {
  $nextTick: (cb: () => void) => void;
  $refs: { promptInput?: HTMLTextAreaElement };
}

interface FreeChatStore {
  chats: ChatSession[];
  currentChatId: string | null;
  activeModel: string;
  inputPrompt: string;
  attachedImage: string | null;
  isLoading: boolean;
  models: ModelOption[];
  providerStatus: Record<string, boolean>;
  chatPendingDelete: string | null;
  fullscreenImage: string | null;
  mobileMenuOpen: boolean;
  _scrollTimeout: ReturnType<typeof setTimeout> | null;

  init(): Promise<void>;
  readonly currentChat: ChatSession | undefined;
  readonly configuredProviders: ProviderInfo[];
  readonly activeProviders: ProviderInfo[];
  readonly modelGroups: ModelGroup[];
  getModelsForProvider(providerId: string): ModelOption[];
  getChatIcon(chat: ChatSession | null | undefined): string;
  saveChats(): void;
  createWelcomeChat(): void;
  newChat(): void;
  selectChat(id: string): void;
  deleteChat(id: string, event?: Event | null): void;
  confirmDeleteChat(): void;
  cancelDeleteChat(): void;
  openImageFullscreen(url: string): void;
  closeImageFullscreen(): void;
  downloadImage(url: string): Promise<void>;
  clearCurrentChat(): void;
  onSubmitForm(event?: Event): void;
  autoResizePrompt(el: HTMLTextAreaElement | null): void;
  onPromptKeydown(event: KeyboardEvent): void;
  onDragOver(event: DragEvent): void;
  renderMarkdown(text: string): string;
  processImageFile(file: File): void;
  removeAttachedImage(): void;
  handlePaste(event: ClipboardEvent): void;
  handleDrop(event: DragEvent): void;
  handleFileSelect(event: Event): void;
  submitMessage(): Promise<void>;
  isImageModelSelected(): boolean;
  handleImageGeneration(rawPrompt: string): Promise<void>;
  handleChatStream(prompt: string, image?: string | null): Promise<void>;
  scrollToBottom(): void;
  scrollToBottomThrottled(): void;
  exportData(): void;
  importData(event: Event): void;
}

const win = globalThis as unknown as {
  marked?: MarkedGlobal;
  hljs?: HljsGlobal;
};

let markedConfigured = false;

function escapeCodeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function configureMarkedHighlight(): void {
  if (markedConfigured || !win.marked) return;
  markedConfigured = true;
  win.marked.use({
    renderer: {
      code({ text, lang }) {
        let highlighted = escapeCodeHtml(text);
        const hasHljs = Boolean(win.hljs);
        const validLang = lang && win.hljs?.getLanguage(lang) ? lang : null;

        if (hasHljs && win.hljs) {
          try {
            if (validLang) {
              highlighted = win.hljs.highlight(text, {
                language: validLang,
                ignoreIllegals: true,
              }).value;
            } else {
              highlighted = win.hljs.highlightAuto(text).value;
            }
          } catch {
            highlighted = escapeCodeHtml(text);
          }
        }

        const langBadge = lang
          ? `<span class="absolute top-2 right-2 text-[10px] uppercase font-mono opacity-50 px-1.5 py-0.5 rounded bg-base-300/80 select-none">${
            escapeCodeHtml(lang)
          }</span>`
          : "";
        const langClass = validLang ? ` language-${escapeCodeHtml(validLang)}` : "";

        return `<div class="relative group my-3"><pre class="hljs rounded-lg p-4 overflow-x-auto text-xs font-mono leading-relaxed"><code class="${langClass}">${highlighted}</code></pre>${langBadge}</div>`;
      },
    },
  });
}

function readStoredAppMode(): SkaldAppMode {
  try {
    const raw = localStorage.getItem(APP_MODE_STORAGE_KEY);
    return raw === "chat" ? "chat" : "skald";
  } catch {
    return "skald";
  }
}

export function registerSkaldAppStore(Alpine: AlpineInstance): void {
  const appStore: SkaldAppStore = {
    mode: readStoredAppMode(),
    setMode(this: SkaldAppStore, nextMode: SkaldAppMode) {
      this.mode = nextMode === "chat" ? "chat" : "skald";
      try {
        localStorage.setItem(APP_MODE_STORAGE_KEY, this.mode);
      } catch {
        // Ignore storage errors
      }
    },
  };
  (Alpine as unknown as { store: (name: string, value: SkaldAppStore) => void }).store("skaldApp", appStore);
}

export function registerFreeChatData(Alpine: FreeChatAlpineInstance): void {
  configureMarkedHighlight();

  Alpine.data("freeChat", () => {
    const store: FreeChatStore & ThisType<FreeChatStore & FreeChatAlpineMagics> = {
      chats: Alpine.$persist<ChatSession[]>([]).as("chatmate_chats_v1"),
      currentChatId: Alpine.$persist<string | null>(null).as("chatmate_active_chat_id_v1"),
      activeModel: Alpine.$persist("").as("chatmate_model_v1"),

      inputPrompt: "",
      attachedImage: null,
      isLoading: false,
      models: [],
      providerStatus: {},
      chatPendingDelete: null,
      fullscreenImage: null,
      mobileMenuOpen: false,
      _scrollTimeout: null,

      async init() {
        configureMarkedHighlight();

        try {
          const res = await fetch("./api/free-chat/models");
          if (res.ok) {
            const data = (await res.json()) as {
              models?: ModelOption[];
              providers?: Record<string, boolean>;
            };
            this.models = data.models || [];
            this.providerStatus = data.providers || {};

            const exists = this.models.some((m) => m.id === this.activeModel);
            if (!exists && this.models.length > 0) {
              const firstTextModel = this.models.find((m) => m.type === "text");
              this.activeModel = firstTextModel ? firstTextModel.id : this.models[0].id;
            }
          }
        } catch (e) {
          console.warn("Could not load free-chat models from server:", e);
        }

        if (!Array.isArray(this.chats) || this.chats.length === 0) {
          this.createWelcomeChat();
        } else if (!this.currentChatId || !this.currentChat) {
          this.currentChatId = this.chats[0].id;
        }

        this.$nextTick(() => this.scrollToBottom());
      },

      get currentChat(): ChatSession | undefined {
        return this.chats.find((c) => c.id === this.currentChatId) || this.chats[0];
      },

      get configuredProviders(): ProviderInfo[] {
        const seen = new Set<string>();
        const list: ProviderInfo[] = [];
        for (const m of this.models) {
          if (!seen.has(m.provider)) {
            seen.add(m.provider);
            list.push({ id: m.provider, name: m.providerName || m.provider });
          }
        }
        return list;
      },

      get activeProviders(): ProviderInfo[] {
        return this.configuredProviders.filter((p) => p.id !== "fallback");
      },

      get modelGroups(): ModelGroup[] {
        const groups: ModelGroup[] = [];

        for (const p of this.configuredProviders) {
          const textModels = this.models.filter((m) => m.provider === p.id && m.type === "text");
          if (textModels.length > 0) {
            groups.push({
              id: `text_${p.id}`,
              label: `💬 ${p.name} (Chat)`,
              models: textModels,
            });
          }
        }

        for (const p of this.configuredProviders) {
          const imageModels = this.models.filter((m) => m.provider === p.id && m.type === "image");
          if (imageModels.length > 0) {
            groups.push({
              id: `image_${p.id}`,
              label: `🎨 ${p.name} (Bild)`,
              models: imageModels,
            });
          }
        }

        return groups;
      },

      getModelsForProvider(providerId: string): ModelOption[] {
        return this.models.filter((m) => m.provider === providerId);
      },

      getChatIcon(chat: ChatSession | null | undefined): string {
        if (!chat || !Array.isArray(chat.messages)) return "💬";
        return chat.messages.some((m) => m.type === "image") ? "🎨" : "💬";
      },

      saveChats() {
        this.chats = [...this.chats];
      },

      createWelcomeChat() {
        const welcomeChat: ChatSession = {
          id: "chat_" + Date.now(),
          title: "Willkommen",
          model: this.activeModel,
          createdAt: Date.now(),
          messages: [
            {
              id: "msg_welcome",
              role: "assistant",
              content:
                "Willkommen im **Freien Chat**!\n\n- 🔒 **Zero-Logging & Local Store:** Alle Dialoge bleiben ausschließlich in deinem Browser-Speicher (`localStorage`).\n- 💬 **Text, Code & Vision:** Bilder einfach per `Strg+V` in das Eingabefeld einfügen oder anhängen.\n- 🎨 **Bildgenerierung:** Tippe `/image <Beschreibung>` (z.B. `/image Ein Espresso auf einer italienischen Marmorplatte`), um direkt Bilder zu erzeugen.",
              type: "text",
              timestamp: Date.now(),
            },
          ],
        };
        this.chats = [welcomeChat];
        this.currentChatId = welcomeChat.id;
      },

      newChat() {
        const newId = "chat_" + Date.now();
        const freshChat: ChatSession = {
          id: newId,
          title: "Neuer Dialog",
          model: this.activeModel,
          createdAt: Date.now(),
          messages: [],
        };
        this.chats.unshift(freshChat);
        this.currentChatId = newId;
        this.saveChats();
        this.$nextTick(() => this.scrollToBottom());
      },

      selectChat(id: string) {
        this.currentChatId = id;
        this.mobileMenuOpen = false;
        this.$nextTick(() => this.scrollToBottom());
      },

      deleteChat(id: string, event: Event | null = null) {
        event?.stopPropagation?.();
        this.chatPendingDelete = id;
        const dlg = document.getElementById("free-chat-confirm-delete-dialog") as HTMLDialogElement | null;
        dlg?.showModal();
      },

      confirmDeleteChat() {
        const id = this.chatPendingDelete;
        this.chatPendingDelete = null;
        const dlg = document.getElementById("free-chat-confirm-delete-dialog") as HTMLDialogElement | null;
        dlg?.close();

        if (this.chats.length <= 1) {
          this.createWelcomeChat();
          return;
        }
        this.chats = this.chats.filter((c) => c.id !== id);
        if (this.currentChatId === id) {
          this.currentChatId = this.chats[0].id;
        }
        this.saveChats();
      },

      cancelDeleteChat() {
        this.chatPendingDelete = null;
        const dlg = document.getElementById("free-chat-confirm-delete-dialog") as HTMLDialogElement | null;
        dlg?.close();
      },

      openImageFullscreen(url: string) {
        if (!url) return;
        this.fullscreenImage = url;
        const dlg = document.getElementById("free-chat-image-lightbox-dialog") as HTMLDialogElement | null;
        dlg?.showModal();
      },

      closeImageFullscreen() {
        const dlg = document.getElementById("free-chat-image-lightbox-dialog") as HTMLDialogElement | null;
        dlg?.close();
        this.fullscreenImage = null;
      },

      async downloadImage(url: string) {
        if (!url) return;
        try {
          const res = await fetch(url);
          const blob = await res.blob();
          const ext = blob.type.split("/")[1]?.split(";")[0] || "png";
          const blobUrl = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = blobUrl;
          link.download = `skald-chat-${Date.now()}.${ext}`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        } catch (e) {
          console.error("Bild-Download fehlgeschlagen:", e);
        }
      },

      clearCurrentChat() {
        if (this.currentChat) {
          this.currentChat.messages = [];
          this.saveChats();
        }
      },

      onSubmitForm(event?: Event) {
        event?.preventDefault?.();
        void this.submitMessage();
      },

      autoResizePrompt(el: HTMLTextAreaElement | null) {
        if (!el) return;
        el.style.height = "auto";
        el.style.height = Math.min(el.scrollHeight, 144) + "px";
      },

      onPromptKeydown(event: KeyboardEvent) {
        if (!event || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        const isMobileTouch = typeof window !== "undefined" && (
          (typeof globalThis.matchMedia === "function" && globalThis.matchMedia("(pointer: coarse)").matches) ||
          (navigator.maxTouchPoints > 0 && globalThis.innerWidth < 768)
        );
        if (isMobileTouch && !event.ctrlKey && !event.metaKey) return;
        event.preventDefault?.();
        void this.submitMessage();
      },

      onDragOver(event: DragEvent) {
        event?.preventDefault?.();
      },

      renderMarkdown(text: string): string {
        if (!text) return "";
        configureMarkedHighlight();
        try {
          if (win.marked?.parse) {
            const parsed = win.marked.parse(text, { async: false });
            if (typeof parsed === "string") {
              return parsed;
            }
          }
        } catch (err) {
          console.warn("Markdown parse warning:", err);
        }
        const escaped = text
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
        return escaped.replace(/\n/g, "<br>");
      },

      processImageFile(file: File) {
        if (!file || !file.type.startsWith("image/")) return;

        const reader = new FileReader();
        reader.onload = (e) => {
          const src = e.target?.result;
          if (typeof src !== "string") return;
          const img = new Image();
          img.onload = () => {
            const maxDim = 1600;
            let width = img.width;
            let height = img.height;

            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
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

      removeAttachedImage() {
        this.attachedImage = null;
      },

      handlePaste(event: ClipboardEvent) {
        const items = event.clipboardData?.items;
        if (!items) return;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.indexOf("image") !== -1) {
            const file = item.getAsFile();
            if (file) {
              event.preventDefault();
              this.processImageFile(file);
              return;
            }
          }
        }
      },

      handleDrop(event: DragEvent) {
        event.preventDefault();
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return;

        for (let i = 0; i < files.length; i++) {
          if (files[i].type.startsWith("image/")) {
            this.processImageFile(files[i]);
            break;
          }
        }
      },

      handleFileSelect(event: Event) {
        const target = event.target as HTMLInputElement | null;
        const file = target?.files?.[0];
        if (!file) return;
        this.processImageFile(file);
        if (target) target.value = "";
      },

      async submitMessage() {
        const prompt = this.inputPrompt.trim();
        const image = this.attachedImage;
        if ((!prompt && !image) || this.isLoading) return;

        this.inputPrompt = "";
        this.attachedImage = null;
        if (this.$refs?.promptInput) {
          this.$refs.promptInput.style.height = "auto";
        }
        const chat = this.currentChat;
        if (!chat) return;

        if (
          chat.messages.filter((m) => m.role === "user").length === 0 &&
          chat.title === "Neuer Dialog"
        ) {
          const titleSource = prompt || "Bildanalyse";
          chat.title = titleSource.length > 25 ? titleSource.slice(0, 25) + "..." : titleSource;
        }

        if (!image && (prompt.startsWith("/image ") || this.isImageModelSelected())) {
          await this.handleImageGeneration(prompt);
          return;
        }

        if (image && this.isImageModelSelected()) {
          const textModel = this.models.find((m) => m.type === "text");
          if (textModel) {
            this.activeModel = textModel.id;
          }
        }

        await this.handleChatStream(prompt, image);
      },

      isImageModelSelected(): boolean {
        const m = this.models.find((model) => model.id === this.activeModel);
        return Boolean(m && m.type === "image");
      },

      async handleImageGeneration(rawPrompt: string) {
        const chat = this.currentChat;
        if (!chat) return;
        const cleanPrompt = rawPrompt.replace(/^\/image\s*/, "").trim();

        chat.messages.push({
          id: "msg_" + Date.now(),
          role: "user",
          content: rawPrompt,
          type: "text",
          timestamp: Date.now(),
        });

        chat.messages.push({
          id: "msg_" + (Date.now() + 1),
          role: "assistant",
          content: cleanPrompt,
          type: "image",
          imageUrl: null,
          loading: true,
          timestamp: Date.now(),
        });
        const imgMsgIdx = chat.messages.length - 1;
        this.isLoading = true;
        this.$nextTick(() => this.scrollToBottom());

        try {
          const targetImageModel = this.isImageModelSelected() ? this.activeModel : this.models.find((m) => m.type === "image")?.id || "";

          const res = await fetch("./api/free-chat/image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              prompt: cleanPrompt,
              model: targetImageModel,
              aspectRatio: "1:1",
            }),
          });

          if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || "HTTP " + res.status);
          }

          const data = (await res.json()) as { imageUrl?: string };
          chat.messages[imgMsgIdx] = {
            ...chat.messages[imgMsgIdx],
            imageUrl: data.imageUrl ?? null,
          };
        } catch (err) {
          chat.messages[imgMsgIdx] = {
            ...chat.messages[imgMsgIdx],
            error: "Bildgenerierung fehlgeschlagen: " + (err instanceof Error ? err.message : "Unbekannt"),
          };
        } finally {
          chat.messages[imgMsgIdx] = {
            ...chat.messages[imgMsgIdx],
            loading: false,
          };
          this.isLoading = false;
          this.$nextTick(() => this.scrollToBottom());
        }
      },

      async handleChatStream(prompt: string, image: string | null = null) {
        const chat = this.currentChat;
        if (!chat) return;

        chat.messages.push({
          id: "msg_" + Date.now(),
          role: "user",
          content: prompt,
          imageUrl: image,
          type: image ? "multimodal" : "text",
          timestamp: Date.now(),
        });

        chat.messages.push({
          id: "msg_" + (Date.now() + 1),
          role: "assistant",
          content: "",
          type: "text",
          timestamp: Date.now(),
        });
        const assistantMsgIdx = chat.messages.length - 1;

        this.isLoading = true;
        this.$nextTick(() => this.scrollToBottom());

        const candidates = chat.messages
          .filter(
            (m) =>
              (m.type === "text" || m.type === "multimodal" || Boolean(m.imageUrl)) &&
              (Boolean(m.content) || Boolean(m.imageUrl)),
          )
          .slice(-10);

        let lastImageIdx = -1;
        for (let i = candidates.length - 1; i >= 0; i--) {
          if (candidates[i].imageUrl) {
            lastImageIdx = i;
            break;
          }
        }

        const messagesPayload = candidates.map((m, idx) => {
          if (m.imageUrl && idx === lastImageIdx) {
            return {
              role: m.role,
              content: [
                { type: "text", text: m.content || "Beschreibe dieses Bild." },
                { type: "image_url", image_url: { url: m.imageUrl } },
              ],
            };
          }
          if (m.imageUrl && idx !== lastImageIdx) {
            const textNote = m.content ? `[Vorheriges Bild: "${m.content}"]` : "[Vorheriges Bild bereits analysiert]";
            return { role: m.role, content: textNote };
          }
          return { role: m.role, content: m.content };
        });

        try {
          const response = await fetch("./api/free-chat/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: this.activeModel,
              messages: messagesPayload,
            }),
          });

          if (!response.ok || !response.body) {
            throw new Error("HTTP " + response.status);
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let buffer = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || !trimmed.startsWith("data:")) continue;

              const dataStr = trimmed.replace(/^data:\s*/, "");
              if (dataStr === "[DONE]") break;

              try {
                const parsed = JSON.parse(dataStr) as {
                  choices?: { delta?: { content?: string } }[];
                };
                const deltaContent = parsed.choices?.[0]?.delta?.content;
                if (deltaContent) {
                  const current = chat.messages[assistantMsgIdx];
                  chat.messages[assistantMsgIdx] = {
                    ...current,
                    content: current.content + deltaContent,
                  };
                  this.scrollToBottomThrottled();
                }
              } catch {
                // Ignore partial JSON chunks
              }
            }
          }
        } catch (err) {
          const current = chat.messages[assistantMsgIdx];
          chat.messages[assistantMsgIdx] = {
            ...current,
            content: current.content + "\n\n❌ **Verbindungsfehler:** " +
              (err instanceof Error ? err.message : "Unbekannt"),
          };
        } finally {
          this.isLoading = false;
          this.$nextTick(() => this.scrollToBottom());
        }
      },

      scrollToBottom() {
        const container = document.getElementById("free-chat-thread");
        if (container) {
          container.scrollTop = container.scrollHeight;
        }
      },

      scrollToBottomThrottled() {
        if (this._scrollTimeout !== null) return;
        this._scrollTimeout = setTimeout(() => {
          this.scrollToBottom();
          this._scrollTimeout = null;
        }, 50);
      },

      exportData() {
        const json = JSON.stringify(this.chats, null, 2);
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `chatmate-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
      },

      importData(event: Event) {
        const target = event.target as HTMLInputElement | null;
        const file = target?.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const raw = e.target?.result;
            if (typeof raw !== "string") return;
            const parsed: unknown = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              this.chats = parsed as ChatSession[];
              this.currentChatId = (parsed[0] as ChatSession | undefined)?.id || null;
              alert("Backup erfolgreich importiert! (" + parsed.length + " Chats)");
            }
          } catch (err) {
            alert("Fehler beim Lesen der Datei: " + (err instanceof Error ? err.message : "Unbekannt"));
          }
        };
        reader.readAsText(file);
      },
    };
    return store;
  });
}
