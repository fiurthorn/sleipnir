/**
 * @project Sleipnir Stack / Client
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerSafeHtmlDirective, registerThemeStore } from "./alpine-helpers.ts";
import { showAlert } from "./alerts.ts";
import { cookiePersistPlugin } from "./cookie-persist.ts";
import type { AlpineInstance, SleipnirWindow } from "./types.ts";

export function blurOut(
  scope: { show: boolean },
  el: HTMLElement,
  timeout: number = 5000,
): void {
  setTimeout(() => {
    scope.show = false;
    setTimeout(() => el.remove(), 100);
  }, timeout);
}

export function hello(): void {
  alert("Corvus Corax");
}

export function initSleipnirClient(): void {
  const win = globalThis as unknown as SleipnirWindow;
  win.showAlert = showAlert;
  win.blurOut = blurOut;
  win.hello = hello;

  if (typeof document === "undefined") return;

  document.addEventListener("alpine:init", () => {
    const Alpine = (globalThis as unknown as { Alpine?: AlpineInstance })
      .Alpine;
    if (!Alpine) return;

    // Register central stores & plugins
    Alpine.plugin(cookiePersistPlugin);
    registerThemeStore(Alpine);
    registerDialogSystem(Alpine);

    Alpine.data("globalActions", () => ({
      hello: win.hello,
    }));

    registerMateSwitcher(Alpine);
    registerSafeHtmlDirective(Alpine);
  });
}

// Auto-run if executed in browser environment
if (typeof globalThis !== "undefined" && "document" in globalThis) {
  initSleipnirClient();
}
