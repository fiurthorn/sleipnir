/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { AlpineInstance } from "@sleipnir/client";

interface SessionInfo {
  token: string;
  label?: string;
  status?: string;
  expiresAt?: string;
}

interface SessionResponse {
  ok?: boolean;
  error?: string;
  session?: SessionInfo;
}

interface SessionSubmitResponse {
  ok?: boolean;
  error?: string;
}

interface ScanPageCapturedDetail {
  pageIndex?: number;
  dataUrl?: string;
}

interface SessionScanComponent {
  token: string;
  session: SessionInfo | null;
  pages: string[];
  label: string;
  isLoading: boolean;
  isSubmitting: boolean;
  submitted: boolean;
  errorMessage: string;
  init(): void;
  loadSession(): Promise<void>;
  openScannerForPage(pageIndex: number): void;
  onPageCaptured(detail: ScanPageCapturedDetail): void;
  removePage(index: number): void;
  movePageUp(index: number): void;
  submitSession(): Promise<void>;
}

function getAlpine(): AlpineInstance | undefined {
  return (globalThis as { Alpine?: AlpineInstance }).Alpine;
}

function isScanPageCapturedDetail(
  value: unknown,
): value is ScanPageCapturedDetail {
  return typeof value === "object" && value !== null;
}

function createSessionScanApp(tokenArg: unknown): SessionScanComponent {
  const token = typeof tokenArg === "string" ? tokenArg : "";

  return {
    token,
    session: null,
    pages: [],
    label: "",
    isLoading: true,
    isSubmitting: false,
    submitted: false,
    errorMessage: "",

    init(): void {
      globalThis.addEventListener("scan-page-captured", (event: Event) => {
        if (!(event instanceof CustomEvent)) {
          return;
        }
        if (isScanPageCapturedDetail(event.detail)) {
          this.onPageCaptured(event.detail);
        }
      });
      void this.loadSession();
    },

    async loadSession(): Promise<void> {
      if (!this.token) {
        this.errorMessage = "Ungültiger Session-Token.";
        this.isLoading = false;
        return;
      }

      this.isLoading = true;
      this.errorMessage = "";
      try {
        const res = await fetch(
          `./api/sessions/${encodeURIComponent(this.token)}`,
        );
        const data = (await res.json()) as SessionResponse;
        if (!res.ok || !data.ok || !data.session) {
          this.errorMessage = data.error ?? "Session nicht gefunden.";
          return;
        }
        this.session = data.session;
        if (data.session.label) {
          this.label = data.session.label;
        }
      } catch (err) {
        console.error("[SessionScan] Failed to load session:", err);
        this.errorMessage = "Session konnte nicht geladen werden.";
      } finally {
        this.isLoading = false;
      }
    },

    openScannerForPage(pageIndex: number): void {
      const existingImage = pageIndex >= 0 && pageIndex < this.pages.length ? (this.pages[pageIndex] ?? null) : null;
      globalThis.dispatchEvent(
        new CustomEvent("open-scan-editor", {
          detail: { pageIndex, existingImage },
        }),
      );
    },

    onPageCaptured(detail: ScanPageCapturedDetail): void {
      if (typeof detail.dataUrl !== "string" || !detail.dataUrl) {
        return;
      }

      if (
        typeof detail.pageIndex === "number" &&
        detail.pageIndex >= 0 &&
        detail.pageIndex < this.pages.length
      ) {
        this.pages[detail.pageIndex] = detail.dataUrl;
        return;
      }
      this.pages.push(detail.dataUrl);
    },

    removePage(index: number): void {
      if (index < 0 || index >= this.pages.length) {
        return;
      }
      this.pages.splice(index, 1);
    },

    movePageUp(index: number): void {
      if (index <= 0 || index >= this.pages.length) {
        return;
      }
      const prev = this.pages[index - 1];
      const curr = this.pages[index];
      if (prev === undefined || curr === undefined) {
        return;
      }
      this.pages.splice(index - 1, 2, curr, prev);
    },

    async submitSession(): Promise<void> {
      if (this.pages.length === 0 || this.isSubmitting || !this.token) {
        return;
      }

      this.isSubmitting = true;
      this.errorMessage = "";
      try {
        const res = await fetch(
          `./api/sessions/${encodeURIComponent(this.token)}/submit`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              pages: this.pages,
              label: this.label.trim(),
            }),
          },
        );
        const data = (await res.json()) as SessionSubmitResponse;
        if (!res.ok || !data.ok) {
          this.errorMessage = data.error ?? "Senden fehlgeschlagen.";
          return;
        }
        this.submitted = true;
      } catch (err) {
        console.error("[SessionScan] Submit failed:", err);
        this.errorMessage = "Netzwerkfehler beim Übertragen.";
      } finally {
        this.isSubmitting = false;
      }
    },
  };
}

function registerSessionScanClient(): void {
  const alpine = getAlpine();
  if (!alpine) {
    return;
  }
  alpine.data("sessionScanApp", (token: unknown) => createSessionScanApp(token));
}

if (getAlpine()) {
  registerSessionScanClient();
} else {
  document.addEventListener("alpine:init", registerSessionScanClient, {
    once: true,
  });
}
