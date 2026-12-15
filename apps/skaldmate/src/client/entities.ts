/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { SkaldStore } from "./types.ts";
import { createCharacterAndPersonaMethods } from "./entities/characters-personas.ts";
import { createGmAndSceneMethods } from "./entities/gm-scenes.ts";
import { createLocationAndImageMethods } from "./entities/locations-images.ts";

/** Kombiniert alle Entitäts- und Szenen-Editor-Methoden für den Skaldmate-Store. */
export function createEntitiesMethods(): ThisType<SkaldStore> {
  return Object.assign(
    {},
    createCharacterAndPersonaMethods(),
    createLocationAndImageMethods(),
    createGmAndSceneMethods(),
  );
}
