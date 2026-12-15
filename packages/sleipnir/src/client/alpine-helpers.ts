/**
 * @project Sleipnir Stack / Client
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { createDialogSystem, showAlert } from "./alerts.ts";
import { initLoadingOverlay } from "./loading.ts";
import { sanitizeHtml } from "./sanitize.ts";
import { themeStore } from "./theme.ts";
import type { AlpineInstance, SleipnirWindow } from "./types.ts";

/**
 * Registers the central `theme` store on Alpine.
 */
export function registerThemeStore(Alpine: AlpineInstance): void {
  Alpine.store("theme", themeStore);
  initLoadingOverlay();
}

const MOBILE_HEADROOM_MAX_WIDTH = 768;
let headroomControllerInstalled = false;

/**
 * Installs a single global scroll/touch controller for all `[data-headroom]` elements.
 * Supports `data-headroom="mobile"` (default, `< 768px`) and `data-headroom="always"`.
 * Locking: any element with `[data-headroom-lock="true"]` or open `<dialog open>` keeps headers visible.
 */
export function installHeadroomController(): void {
  if (headroomControllerInstalled) return;
  headroomControllerInstalled = true;

  const scrollStates = new WeakMap<Element, { lastTop: number; accDelta: number }>();
  const clearHeightTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
  let isHidden = false;
  let lastToggleAt = 0;
  let touchStartY: number | null = null;

  const isLocked = (): boolean => {
    return Boolean(document.querySelector('[data-headroom-lock="true"], dialog[open]'));
  };

  const animateElementHidden = (el: HTMLElement, hide: boolean) => {
    const existingTimer = clearHeightTimers.get(el);
    if (existingTimer) {
      clearTimeout(existingTimer);
      clearHeightTimers.delete(el);
    }

    const currentlyHidden = el.getAttribute("data-headroom-hidden") === "true";
    if (hide === currentlyHidden) return;

    if (hide) {
      const measured = el.scrollHeight;
      if (measured > 0) {
        el.style.maxHeight = `${measured}px`;
        // Force layout so transition from measured px -> 0px interpolates smoothly
        void el.offsetHeight;
      }
      el.setAttribute("data-headroom-hidden", "true");
      el.style.maxHeight = "0px";
    } else {
      el.removeAttribute("data-headroom-hidden");
      const targetHeight = el.scrollHeight;
      el.style.maxHeight = targetHeight > 0 ? `${targetHeight}px` : "";
      const timer = setTimeout(() => {
        if (el.getAttribute("data-headroom-hidden") !== "true") {
          el.style.maxHeight = "";
        }
        clearHeightTimers.delete(el);
      }, 240);
      clearHeightTimers.set(el, timer);
    }
  };

  const applyHeadroomState = (nextHidden: boolean, now: number) => {
    const isMobile = globalThis.innerWidth < MOBILE_HEADROOM_MAX_WIDTH;
    const elements = document.querySelectorAll<HTMLElement>("[data-headroom]");
    elements.forEach((el) => {
      const mode = (el.getAttribute("data-headroom") || "mobile").trim().toLowerCase();
      const active = mode === "always" || (mode === "mobile" && isMobile);
      const shouldHide = active && nextHidden && !isLocked();
      animateElementHidden(el, shouldHide);
    });
    isHidden = nextHidden;
    lastToggleAt = now;
  };

  document.addEventListener(
    "scroll",
    (event: Event) => {
      const rawTarget = event.target;
      const target = rawTarget === document ? (document.scrollingElement || document.documentElement) : rawTarget;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest("[data-headroom]")) return;
      if (target.scrollHeight <= target.clientHeight + 32) return;

      const st = Math.max(0, target.scrollTop);
      const prevState = scrollStates.get(target) ?? { lastTop: st, accDelta: 0 };
      const delta = st - prevState.lastTop;
      prevState.lastTop = st;

      const now = Date.now();
      // Ignore layout-shift scroll events triggered during the hide/show transition
      if (now - lastToggleAt < 320) {
        prevState.accDelta = 0;
        scrollStates.set(target, prevState);
        return;
      }

      if (isLocked() || st <= 16) {
        prevState.accDelta = 0;
        scrollStates.set(target, prevState);
        if (isHidden) applyHeadroomState(false, now);
        return;
      }

      // Reset accumulated delta when scroll direction reverses
      if ((delta > 0 && prevState.accDelta < 0) || (delta < 0 && prevState.accDelta > 0)) {
        prevState.accDelta = delta;
      } else {
        prevState.accDelta += delta;
      }
      scrollStates.set(target, prevState);

      if (prevState.accDelta > 24 && !isHidden) {
        prevState.accDelta = 0;
        applyHeadroomState(true, now);
      } else if (prevState.accDelta < -16 && isHidden) {
        prevState.accDelta = 0;
        applyHeadroomState(false, now);
      }
    },
    { capture: true, passive: true },
  );

  document.addEventListener(
    "touchstart",
    (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        touchStartY = null;
        return;
      }
      touchStartY = event.touches[0].clientY;
    },
    { passive: true },
  );

  document.addEventListener(
    "touchmove",
    (event: TouchEvent) => {
      if (touchStartY === null || !isHidden || event.touches.length !== 1) return;
      const dy = event.touches[0].clientY - touchStartY;
      if (dy > 36) {
        const now = Date.now();
        if (now - lastToggleAt >= 320) {
          applyHeadroomState(false, now);
          touchStartY = null;
        }
      }
    },
    { passive: true },
  );

  globalThis.addEventListener("resize", () => {
    applyHeadroomState(isHidden, Date.now());
  });
}

/**
 * Registers the `mateSwitcher` Alpine component for cross-app navigation links.
 */
export function registerMateSwitcher(Alpine: AlpineInstance): void {
  installHeadroomController();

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

      root.querySelectorAll<HTMLAnchorElement>("a[data-mate-root-path]").forEach((link) => {
        const rootPath = link.dataset.mateRootPath || "";
        if (hostname.endsWith(".mate.fiurthorn.de")) {
          link.href = `${protocol}//mate.fiurthorn.de/${rootPath}`;
        } else if (
          hostname === "mate.fiurthorn.de" ||
          hostname === "midgard.corvus-phrygian.ts.net" ||
          hostname === "midgard.fritz.box" ||
          hostname === "midgard"
        ) {
          link.href = `${protocol}//${hostname}/${rootPath}`;
        } else {
          link.href = `https://mate.fiurthorn.de/${rootPath}`;
        }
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
