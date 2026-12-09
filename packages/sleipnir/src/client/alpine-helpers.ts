/**
 * @project Sleipnir Stack / Client
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { createDialogSystem, showAlert } from "./alerts.ts";
import { sanitizeHtml } from "./sanitize.ts";
import { themeStore } from "./theme.ts";
import type { AlpineInstance, SleipnirWindow } from "./types.ts";

/**
 * Registers the central `theme` store on Alpine.
 */
export function registerThemeStore(Alpine: AlpineInstance): void {
  Alpine.store("theme", themeStore);
}

/**
 * Registers the `mateSwitcher` Alpine component for cross-app navigation links.
 */
export function registerMateSwitcher(Alpine: AlpineInstance): void {
  Alpine.data("mateSwitcher", () => ({
    init() {
      const root = (this as unknown as { $el?: HTMLElement }).$el;
      if (!root) return;
      const { protocol, hostname, port } = globalThis.location;
      const hasSubdomainHost = hostname.includes(".") && !port && !/^\d+\.\d+\.\d+\.\d+$/.test(hostname);
      const restHost = hasSubdomainHost ? hostname.slice(hostname.indexOf(".")) : "";

      root.querySelectorAll<HTMLAnchorElement>("a[data-mate-sub]").forEach((link) => {
        const sub = link.dataset.mateSub;
        const targetPort = link.dataset.matePort;
        const pathSuffix = link.dataset.matePath || "";
        if (!sub || !targetPort) return;
        link.href = hasSubdomainHost ? `${protocol}//${sub}${restHost}/${pathSuffix}` : `${protocol}//${hostname}:${targetPort}/${pathSuffix}`;
      });
    },
  }));
}

/**
 * Registers the XSS-sanitized `x-html` directive for Alpine CSP.
 */
export function registerSafeHtmlDirective(Alpine: AlpineInstance): void {
  Alpine.directive(
    "html",
    (el, { expression }, { effect, evaluateLater }) => {
      const evaluate = evaluateLater(expression);
      effect(() => {
        evaluate((value) => {
          const safe = sanitizeHtml(typeof value === "string" ? value : "");
          Alpine.mutateDom(() => {
            el.innerHTML = safe;
          });
        });
      });
    },
  );
}

/**
 * Registers `dialogSystem`, `autoHide`, and `globalThis.showAlert` for AlertZone.
 */
export function registerDialogSystem(Alpine: AlpineInstance): void {
  const win = globalThis as unknown as SleipnirWindow;
  win.showAlert = showAlert;

  Alpine.data("dialogSystem", createDialogSystem);
  Alpine.data("autoHide", (timeout: unknown = 5000) => ({
    show: true,
    init() {
      setTimeout(() => {
        (this as unknown as { show: boolean }).show = false;
        setTimeout(() => {
          const el = (this as unknown as { $el: HTMLElement }).$el;
          el?.remove();
        }, 100);
      }, typeof timeout === "number" ? timeout : 5000);
    },
  }));
}
