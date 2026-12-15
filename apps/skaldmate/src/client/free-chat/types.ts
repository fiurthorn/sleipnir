/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { AlpineInstance } from "@sleipnir/client";

export type SkaldAppMode = "skald" | "chat";

export interface ModelOption {
  id: string;
  name: string;
  provider: string;
  providerName?: string;
  type: "text" | "image";
}

export interface ProviderInfo {
  id: string;
  name: string;
}

export interface ModelGroup {
  id: string;
  label: string;
  models: ModelOption[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  type: "text" | "image" | "multimodal";
  imageUrl?: string | null;
  loading?: boolean;
  error?: string;
  timestamp: number;
}

export interface ChatSession {
  id: string;
  title: string;
  model: string;
  createdAt: number;
  messages: ChatMessage[];
}

export interface MarkedGlobal {
  use: (ext: {
    renderer: {
      code: (arg: { text: string; lang?: string }) => string;
    };
  }) => void;
  parse: (text: string, opts?: { async?: boolean }) => string | Promise<string>;
}

export interface HljsGlobal {
  getLanguage: (lang: string) => unknown;
  highlight: (text: string, opts: { language: string; ignoreIllegals?: boolean }) => { value: string };
  highlightAuto: (text: string) => { value: string };
}

export interface PersistChain<T> {
  as: (key: string) => T;
}

export interface FreeChatAlpineInstance extends AlpineInstance {
  $persist: <T>(initial: T) => PersistChain<T>;
}

export interface SkaldAppStore {
  mode: SkaldAppMode;
  setMode(nextMode: SkaldAppMode): void;
}

export interface FreeChatAlpineMagics {
  $nextTick: (cb: () => void) => void;
  $refs: { promptInput?: HTMLTextAreaElement };
}

export interface FreeChatStore {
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
