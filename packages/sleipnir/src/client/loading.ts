/**
 * @project Sleipnir Stack / Client
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

const OVERLAY_ID = "sleipnir-loading-overlay";
const BOOT_FALLBACK_TIMEOUT_MS = 8_000;
const FETCH_OVERLAY_DELAY_MS = 100;

let bootFinished = false;
let activeRequests = 0;
let initialized = false;
let fetchPatched = false;

function getOverlayEl(): HTMLElement | null {
  return typeof document !== "undefined" ? document.getElementById(OVERLAY_ID) : null;
}

function isOverlayLocked(): boolean {
  return !bootFinished || activeRequests > 0;
}

function syncOverlayState(): void {
  const el = getOverlayEl();
  if (!el) return;

  if (!bootFinished) {
    el.dataset.state = "boot";
    el.setAttribute("aria-busy", "true");
    return;
  }

  if (activeRequests > 0) {
    el.dataset.state = "busy";
    el.setAttribute("aria-busy", "true");
    el.focus({ preventScroll: true });
    return;
  }

  el.dataset.state = "idle";
  el.setAttribute("aria-busy", "false");
}

function finishBoot(): void {
  if (bootFinished) return;
  bootFinished = true;
  syncOverlayState();
}

/**
 * Blendet das Lade-Overlay im 96-%-transparenten Sperrmodus (`busy`) ein.
 * Gibt eine idempotente `done()`-Funktion zum Beenden dieses Aufrufs zurück.
 */
export function showLoading(): () => void {
  activeRequests += 1;
  syncOverlayState();

  let released = false;
  return () => {
    if (released) return;
    released = true;
    hideLoading();
  };
}

/**
 * Reduziert den aktiven Lade-Zähler und blendet das Overlay aus, sobald 0 erreicht ist.
 */
export function hideLoading(): void {
  activeRequests = Math.max(0, activeRequests - 1);
  syncOverlayState();
}

/**
 * Führt einen asynchronen (z. B. externen) Aufruf unter aktivem Lade-Overlay aus.
 */
export async function withLoading<T>(task: () => Promise<T>): Promise<T> {
  const done = showLoading();
  try {
    return await task();
  } finally {
    done();
  }
}

function isSilentRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  if (init?.headers) {
    const headers = new Headers(init.headers);
    if (headers.get("X-Sleipnir-Silent") === "1") return true;
    if ((headers.get("Accept") ?? "").includes("text/event-stream")) return true;
  }
  if (input instanceof Request) {
    if (input.headers.get("X-Sleipnir-Silent") === "1") return true;
    if ((input.headers.get("Accept") ?? "").includes("text/event-stream")) return true;
  }
  return false;
}

function installFetchLoadingInterceptor(): void {
  if (fetchPatched || typeof globalThis.fetch !== "function") return;
  fetchPatched = true;

  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (isSilentRequest(input, init)) {
      return await originalFetch(input, init);
    }

    let shown = false;
    const timer = setTimeout(() => {
      shown = true;
      activeRequests += 1;
      syncOverlayState();
    }, FETCH_OVERLAY_DELAY_MS);

    try {
      return await originalFetch(input, init);
    } finally {
      clearTimeout(timer);
      if (shown) {
        hideLoading();
      }
    }
  };
}

function installKeyboardBlocker(): void {
  const blockEvent = (event: Event) => {
    if (!isOverlayLocked()) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };

  for (const type of ["keydown", "keypress", "keyup"] as const) {
    globalThis.addEventListener(type, blockEvent, { capture: true });
  }
}

/**
 * Initialisiert das Boot-Ausblenden nach Alpine-Start (inkl. Fallback) und registriert `globalThis.SleipnirLoading`.
 */
export function initLoadingOverlay(): void {
  if (typeof document === "undefined") return;

  const win = globalThis as unknown as {
    SleipnirLoading?: {
      show: typeof showLoading;
      hide: typeof hideLoading;
      withLoading: typeof withLoading;
    };
  };
  win.SleipnirLoading = {
    show: showLoading,
    hide: hideLoading,
    withLoading,
  };

  if (initialized) return;
  initialized = true;

  installKeyboardBlocker();
  installFetchLoadingInterceptor();

  document.addEventListener("alpine:initialized", () => {
    requestAnimationFrame(() => finishBoot());
  }, { once: true });

  if (document.readyState === "complete") {
    setTimeout(finishBoot, 250);
  } else {
    globalThis.addEventListener("load", () => setTimeout(finishBoot, 250), { once: true });
  }

  setTimeout(finishBoot, BOOT_FALLBACK_TIMEOUT_MS);
}
