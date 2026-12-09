/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerSafeHtmlDirective, registerThemeStore } from "@sleipnir/client";
import { createChatMethods } from "./chat.ts";
import { createEntitiesMethods } from "./entities.ts";
import { registerFreeChatData, registerSkaldAppStore } from "./free-chat.ts";
import { createInitialState, createStateAndNavigationMethods } from "./state.ts";
import { createTtsMethods } from "./tts.ts";
import { mergeDescriptors, type SkaldAlpineInstance } from "./types.ts";
import { createWorkshopMethods } from "./workshop.ts";

const win = globalThis as unknown as {
  Alpine?: SkaldAlpineInstance;
};

document.addEventListener("alpine:init", () => {
  const Alpine = win.Alpine;
  if (!Alpine) return;

  registerThemeStore(Alpine);
  registerDialogSystem(Alpine);
  registerMateSwitcher(Alpine);
  registerSafeHtmlDirective(Alpine);
  registerSkaldAppStore(Alpine);
  registerFreeChatData(Alpine);

  Alpine.data("skaldmate", () =>
    mergeDescriptors(
      createInitialState(Alpine),
      createStateAndNavigationMethods(),
      createTtsMethods(),
      createChatMethods(),
      createWorkshopMethods(),
      createEntitiesMethods(),
    ));
});
