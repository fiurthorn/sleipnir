/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SkaldAppMode } from "../free-chat.ts";
import type { HljsGlobal, MarkedGlobal } from "./types.ts";

const APP_MODE_STORAGE_KEY = "skaldmate_app_mode_v1";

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

export function configureMarkedHighlight(): void {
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

export function readStoredAppMode(): SkaldAppMode {
  try {
    const raw = localStorage.getItem(APP_MODE_STORAGE_KEY);
    return raw === "chat" ? "chat" : "skald";
  } catch {
    return "skald";
  }
}
