/**
 * @project Sleipnir Stack
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference path="./global.d.ts" />
import { randomBytes } from "node:crypto";
import type { ThemeStore } from "./client/types.ts";

export const proxyRedirect: string = function () {
  const path = globalThis.location.pathname;
  if ((path.match(/.*\/proxy\/\d+$/) || path.match(/.*\/proxy\/\d+\/(?:notes|chat|scan)$/)) && !path.endsWith("/")) {
    globalThis.location.replace(path + "/");
  }
}.toString();

export const themeInit: string = function () {
  try {
    const g = globalThis as unknown as {
      localStorage?: { getItem(k: string): string | null };
      matchMedia?: (q: string) => { matches: boolean };
      document?: {
        documentElement: { setAttribute(k: string, v: string): void };
      };
    };
    const saved = g.localStorage?.getItem("sleipnir_theme");
    const prefersDark = g.matchMedia &&
      g.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = saved === "dark" || saved === "corvus-dark" ||
      (!saved && prefersDark);
    g.document?.documentElement.setAttribute(
      "data-theme",
      isDark ? "corvus-dark" : "corvus",
    );
  } catch (_) {
    // ignore
  }
}.toString();

export const themeStoreInit: string = function () {
  document.addEventListener("alpine:init", () => {
    const alpine = (globalThis as unknown as {
      Alpine?: { store(name: string, val: unknown): void };
    }).Alpine;
    if (!alpine) return;
    const store: ThemeStore = {
      mode: "light",
      init() {
        const saved = localStorage.getItem("sleipnir_theme");
        if (saved === "dark" || saved === "corvus-dark") {
          this.mode = "dark";
        } else if (saved === "light" || saved === "corvus") {
          this.mode = "light";
        } else if (globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches) {
          this.mode = "dark";
        }
        this.apply();
      },
      toggle() {
        this.mode = this.mode === "light" ? "dark" : "light";
        this.apply();
      },
      apply() {
        const themeName = this.mode === "dark" ? "corvus-dark" : "corvus";
        document.documentElement.setAttribute("data-theme", themeName);
        localStorage.setItem("sleipnir_theme", this.mode);
      },
    };
    alpine.store("theme", store);
  });
}.toString();

export function parseInteger(input: string | undefined = "0"): number {
  const parsed = parseInt(input);
  return isNaN(parsed) ? 0 : parsed;
}

export function randomId(n: number = 9): string {
  const buffer = randomBytes(Math.ceil(n / 2));
  return buffer.toString("hex").slice(0, n);
}
