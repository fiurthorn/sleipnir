/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerSafeHtmlDirective, registerThemeStore } from "@sleipnir/client";
import { registerDocumentScanner } from "./document-scanner.ts";
import { registerScanApp } from "./scan-app.ts";
import type { ScanAlpineInstance } from "./types.ts";

const win = globalThis as unknown as {
  Alpine?: ScanAlpineInstance;
};

document.addEventListener("alpine:init", () => {
  const Alpine = win.Alpine;
  if (!Alpine) return;

  registerThemeStore(Alpine);
  registerDialogSystem(Alpine);
  registerMateSwitcher(Alpine);
  registerSafeHtmlDirective(Alpine);

  Alpine.store("scanmate", {
    documents: [],
    folders: [""],
    models: [],
    selectedModel: "",
    isLoading: false,
    filterCategory: "",
    filterFolder: "",
    searchQuery: "",
    activeDoc: null,
  });

  registerScanApp(Alpine);
  registerDocumentScanner(Alpine);
});
