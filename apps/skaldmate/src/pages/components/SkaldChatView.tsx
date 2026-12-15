/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ChatMessages } from "./chat/ChatMessages.tsx";
import { ChatNotesDrawer } from "./chat/ChatNotesDrawer.tsx";

/** Aktiver Gruppenchat (View C) mit Notiz-Drawer, Nachrichtenverlauf, Pull-up-Sync und Eingabe. */
export const SkaldChatView = () => (
  <section
    x-show="viewMode === 'chat'"
    class="relative flex-1 min-h-0 flex flex-col overflow-hidden"
    style="display: none;"
  >
    <ChatNotesDrawer />
    <ChatMessages />
    {/* Pull-up Sync Indicator (schwebend über der Eingabebox) */}
    <div
      x-show="pullDistance > 8 || pullSyncing"
      class="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-base-300/95 border border-base-content/15 shadow-lg text-xs font-medium backdrop-blur-sm"
      style="display: none;"
    >
      <span x-show="pullSyncing" class="loading loading-spinner loading-xs" style="display: none;" />
      <span x-text="pullSyncing ? 'Synchronisiere Chat...' : (pullDistance >= 48 ? '↑ Loslassen zum Synchronisieren' : '↑ Hochziehen zum Synchronisieren')" />
    </div>

    {/* Input */}
    <form
      x-on:submit="sendTurn"
      x-bind:class="showNotesPanel ? 'hidden sm:block' : ''"
      class="shrink-0 p-2.5 sm:p-3 md:p-4 border-t border-base-content/10 bg-base-100"
    >
      <div class="max-w-4xl mx-auto flex items-end gap-2">
        <textarea
          id="skald-chat-input"
          rows={2}
          class="textarea textarea-bordered flex-1 text-base sm:text-sm leading-snug min-h-[3.25rem] max-h-40 resize-none py-2 px-3"
          placeholder="Was tust oder sagst du? (@Name spricht gezielt jemanden an)"
          x-model="chatInput"
          x-on:input="autoResizeChatInput"
          x-on:keydown="handleChatKeydown"
          x-bind:disabled="turnLoading"
        />
        <button type="submit" class="btn btn-primary btn-sm md:btn-md shrink-0" x-bind:disabled="turnLoading">
          Senden
        </button>
      </div>
    </form>
  </section>
);
