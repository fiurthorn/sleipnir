/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { WORKSHOP_STORAGE_KEY, type WorkshopMessage } from "./types/domain.ts";

export * from "./types/domain.ts";
export type { SkaldStore } from "./types/store.ts";

export function loadWorkshopMessages(): WorkshopMessage[] {
  try {
    const raw = localStorage.getItem(WORKSHOP_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is WorkshopMessage =>
        Boolean(m) &&
        typeof m === "object" &&
        ((m as WorkshopMessage).role === "user" || (m as WorkshopMessage).role === "assistant") &&
        typeof (m as WorkshopMessage).content === "string",
    );
  } catch {
    return [];
  }
}

export function allowExtrasToMode(val?: boolean | null): string {
  if (val === true) return "true";
  if (val === false) return "false";
  return "";
}

export function modeToAllowExtras(mode: string): boolean | null {
  if (mode === "true") return true;
  if (mode === "false") return false;
  return null;
}

/**
 * Merges property descriptors (preserving getters) onto a target object.
 */
export function mergeDescriptors<T extends object>(target: T, ...sources: object[]): T {
  for (const src of sources) {
    Object.defineProperties(target, Object.getOwnPropertyDescriptors(src));
  }
  return target;
}
