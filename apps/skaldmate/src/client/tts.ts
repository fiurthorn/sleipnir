/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { SkaldStore } from "./types.ts";
import { createTtsLocalEngineMethods } from "./tts/local-engine.ts";
import { createTtsPlaybackAndExportMethods } from "./tts/playback-export.ts";
import { createTtsSettingsMethods } from "./tts/settings-pronunciation.ts";
import { createTtsVoiceConfigMethods } from "./tts/voice-config.ts";

/** Kombiniert alle TTS-Client-Slices für den Skaldmate-Store. */
export function createTtsMethods(): ThisType<SkaldStore> {
  return Object.assign(
    {},
    createTtsSettingsMethods(),
    createTtsVoiceConfigMethods(),
    createTtsLocalEngineMethods(),
    createTtsPlaybackAndExportMethods(),
  );
}
