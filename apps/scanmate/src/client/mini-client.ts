/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { AlpineInstance } from "@sleipnir/client";
import type { PendingScanItem } from "./types.ts";

interface PendingListResponse {
  ok?: boolean;
  items?: PendingScanItem[];
  error?: string;
}

interface PendingMutationResponse {
  ok?: boolean;
  error?: string;
}

interface MiniScanComponent {
  pages: string[];
  label: string;
  pendingItems: PendingScanItem[];
  isSubmitting: boolean;
  isLoadingPending: boolean;
  statusMessage: string;
  errorMessage: string;
  init(): void;
  loadPending(): Promise<void>;
  handleFiles(event: Event): Promise<void>;
  readFileAsDataUrl(file: File): Promise<string>;
  removePage(index: number): void;
  submitToInbox(): Promise<void>;
  deletePending(id: string): Promise<void>;
}

function getAlpine(): AlpineInstance | undefined {
  return (globalThis as { Alpine?: AlpineInstance }).Alpine;
}

function createMiniScanClient(): MiniScanComponent {
  return {
    pages: [],
    label: "",
    pendingItems: [],
    isSubmitting: false,
    isLoadingPending: false,
    statusMessage: "",
    errorMessage: "",

    init(): void {
      void this.loadPending();
    },

    async loadPending(): Promise<void> {
      this.isLoadingPending = true;
      try {
        const res = await fetch("./api/pending");
        const data = (await res.json()) as PendingListResponse;
        if (res.ok && data.ok && Array.isArray(data.items)) {
          this.pendingItems = data.items;
        }
      } catch (err) {
        console.error("[MiniScan] Failed to load pending items:", err);
      } finally {
        this.isLoadingPending = false;
      }
    },

    async handleFiles(event: Event): Promise<void> {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || !target.files) {
        return;
      }

      this.errorMessage = "";
      this.statusMessage = "";
      const files = Array.from(target.files);
      for (const file of files) {
        if (!file.type.startsWith("image/")) {
          continue;
        }
        try {
          const dataUrl = await this.readFileAsDataUrl(file);
          this.pages.push(dataUrl);
        } catch (err) {
          console.error("[MiniScan] Failed to read file:", err);
          this.errorMessage = "Eine Datei konnte nicht gelesen werden.";
        }
      }
      target.value = "";
    },

    readFileAsDataUrl(file: File): Promise<string> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            resolve(reader.result);
            return;
          }
          reject(new Error("Unexpected FileReader result"));
        };
        reader.onerror = () => {
          reject(reader.error ?? new Error("FileReader failed"));
        };
        reader.readAsDataURL(file);
      });
    },

    removePage(index: number): void {
      if (index < 0 || index >= this.pages.length) {
        return;
      }
      this.pages.splice(index, 1);
    },

    async submitToInbox(): Promise<void> {
      if (this.pages.length === 0 || this.isSubmitting) {
        return;
      }

      this.isSubmitting = true;
      this.errorMessage = "";
      this.statusMessage = "";
      try {
        const res = await fetch("./api/pending", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pages: this.pages,
            label: this.label.trim(),
          }),
        });
        const data = (await res.json()) as PendingMutationResponse;
        if (!res.ok || !data.ok) {
          this.errorMessage = data.error ?? "Upload fehlgeschlagen.";
          return;
        }

        this.pages = [];
        this.label = "";
        this.statusMessage = "Dokument in die ScanMate-Queue gesendet.";
        await this.loadPending();
      } catch (err) {
        console.error("[MiniScan] Submit failed:", err);
        this.errorMessage = "Netzwerkfehler beim Senden.";
      } finally {
        this.isSubmitting = false;
      }
    },

    async deletePending(id: string): Promise<void> {
      if (!id) {
        return;
      }
      try {
        const res = await fetch(`./api/pending/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        if (res.ok) {
          await this.loadPending();
        }
      } catch (err) {
        console.error("[MiniScan] Delete pending failed:", err);
      }
    },
  };
}

function registerMiniScanClient(): void {
  const alpine = getAlpine();
  if (!alpine) {
    return;
  }
  alpine.data("miniScanClient", () => createMiniScanClient());
}

if (getAlpine()) {
  registerMiniScanClient();
} else {
  document.addEventListener("alpine:init", registerMiniScanClient, {
    once: true,
  });
}
