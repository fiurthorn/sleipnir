/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SkaldStore } from "./types.ts";
import { createChatMessageMethods } from "./chat/messages-turns.ts";
import { createChatSceneControlMethods } from "./chat/scene-controls.ts";
import { createChatSessionMethods } from "./chat/session-lifecycle.ts";

/** Kombiniert alle Gruppenchat-Methoden für den Skaldmate-Store. */
export function createChatMethods(): ThisType<SkaldStore> {
  return Object.assign(
    {},
    createChatSessionMethods(),
    createChatMessageMethods(),
    createChatSceneControlMethods(),
  );
}
