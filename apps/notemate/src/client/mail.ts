/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { NotemateStore } from "./types.ts";
import { createMailAiChatMethods } from "./mail/ai-chat.ts";
import { createMailAuthMethods } from "./mail/auth.ts";
import { createMailComposerMethods } from "./mail/composer.ts";
import { createMailReaderMethods } from "./mail/reader-actions.ts";

/** Kombiniert alle Mail-Client-Slices für den Notemate-Store. */
export function createMailMethods(): Partial<NotemateStore> {
  return Object.assign(
    {},
    createMailAuthMethods(),
    createMailReaderMethods(),
    createMailComposerMethods(),
    createMailAiChatMethods(),
  );
}
