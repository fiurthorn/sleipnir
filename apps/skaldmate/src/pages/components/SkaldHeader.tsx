/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ThemeToggle } from "@sleipnir/core";
import { AppModeSwitch } from "../AppModeSwitch.tsx";

/** Kopfzeile des Hauptbereichs mit TTS-Steuerung, Chat-Aktionen, Workshop-Toggle und Utility-Menü. */
export const SkaldHeader = () => (
  <header
    x-bind:class="viewMode === 'chat' && !showNotesPanel && headerHidden ? 'max-h-0 min-h-0 py-0 border-b-0 opacity-0 pointer-events-none overflow-hidden' : 'min-h-12 max-h-24 py-1.5 sm:py-2 border-b opacity-100'"
    class="navbar shrink-0 bg-base-100 border-base-content/10 px-2.5 sm:px-4 flex flex-nowrap items-center justify-between gap-2 transition-all duration-200"
  >
    <div class="flex items-center gap-2 min-w-0 flex-1">
      <button
        type="button"
        class="btn btn-ghost btn-sm sm:btn-xs btn-square md:hidden shrink-0"
        x-on:click="openMobileMenu"
        aria-label="Menü öffnen"
      >
        ☰
      </button>
      <span
        class="font-bold text-base sm:text-sm md:text-base truncate"
        x-text="headerTitle"
      />
      <span
        x-show="viewMode === 'chat' && activeSession"
        class="badge badge-sm badge-ghost border border-base-content/15 font-mono hidden lg:inline-flex shrink-0"
        x-text="'📍 ' + activeLocationName"
        style="display: none;"
      />
      <span
        x-show="viewMode === 'chat' && storyTimeDraft"
        class="badge badge-sm badge-ghost border border-base-content/15 font-mono hidden xl:inline-flex shrink-0"
        x-text="'🕒 ' + storyTimeDraft"
        style="display: none;"
      />
    </div>

    {/* Unified Header Actions (Desktop & Mobile) */}
    <div class="flex items-center gap-1.5 shrink-0">
      {/* Active TTS Controls */}
      <div x-show="speakingMessageId" class="flex items-center gap-1" style="display: none;">
        <button
          type="button"
          class="btn btn-sm sm:btn-xs px-2.5 sm:px-2"
          x-bind:class="ttsPaused ? 'btn-success' : 'btn-warning'"
          x-on:click="togglePauseSpeaking"
          title="Sprachausgabe pausieren oder fortsetzen"
        >
          <span class="sm:hidden" x-text="ttsPaused ? '▶' : '⏸'" />
          <span class="hidden sm:inline" x-text="ttsPaused ? '▶ Weiter' : '⏸ Pause'" />
        </button>
        <button
          type="button"
          class="btn btn-sm sm:btn-xs btn-error btn-outline px-2"
          x-on:click="stopSpeaking"
          title="Sprachausgabe komplett beenden"
        >
          ⏹
        </button>
      </div>

      {/* Primary Chat Actions */}
      <template x-if="viewMode === 'chat' && activeSession">
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="btn btn-sm sm:btn-xs btn-outline px-2.5 sm:px-2"
            x-bind:disabled="turnLoading"
            x-on:click="continueScene"
            title="Spielleiter & Charaktere ohne eigene Nachricht fortfahren lassen"
          >
            ▶ Weiter
          </button>
          <button
            type="button"
            class="hidden sm:inline-flex btn btn-xs btn-outline"
            x-bind:disabled="imageLoading"
            x-on:click="generateSceneImage"
            title="Szenenbild aus aktuellem Moment generieren"
          >
            <span x-show="imageLoading" class="loading loading-spinner loading-xs" style="display: none;" />
            <span>🖼 Szene</span>
          </button>
          <button
            type="button"
            class="hidden sm:inline-flex btn btn-xs"
            x-bind:class="showNotesPanel ? 'btn-primary' : 'btn-outline'"
            x-on:click="toggleNotesPanel"
            title="Zustand, Parameter &amp; initialen Prompt anzeigen/ausblenden"
          >
            ⚙️ Zustand
          </button>
        </div>
      </template>

      {/* Desktop Workshop Toggle */}
      <button
        type="button"
        class="hidden sm:inline-flex btn btn-xs btn-outline"
        x-bind:class="showWorkshop ? 'btn-primary' : ''"
        x-on:click="toggleWorkshop"
        title="Neutraler Werkstatt-Chat zum Entwickeln von Charakteren & Szenen"
      >
        🧠 Werkstatt
      </button>

      <AppModeSwitch />
      <ThemeToggle />

      {/* Unified Overflow / Utility Menu */}
      <div class="dropdown dropdown-end">
        <button
          type="button"
          tabindex={0}
          class="btn btn-sm sm:btn-xs btn-ghost btn-square text-base"
          aria-label="Weitere Aktionen"
          title="Weitere Aktionen"
        >
          ⋮
        </button>
        <ul
          tabindex={0}
          class="dropdown-content menu bg-base-200 border border-base-content/15 rounded-box z-50 w-56 p-2 shadow-xl gap-0.5 text-sm sm:text-xs"
        >
          {/* Mobile-only primary shortcuts */}
          <li class="sm:hidden" x-show="viewMode === 'chat' && activeSession" style="display: none;">
            <button
              type="button"
              x-bind:disabled="imageLoading"
              x-on:click="generateSceneImage"
            >
              <span x-show="imageLoading" class="loading loading-spinner loading-xs" style="display: none;" />
              <span>🖼 Szenenbild erstellen</span>
            </button>
          </li>
          <li class="sm:hidden" x-show="viewMode === 'chat' && activeSession" style="display: none;">
            <button type="button" x-on:click="toggleNotesPanel">
              <span x-text="showNotesPanel ? '⚙️ Zustand ausblenden' : '⚙️ Zustand &amp; Prompt'" />
            </button>
          </li>
          <li class="sm:hidden">
            <button type="button" x-on:click="toggleWorkshop">
              <span>🧠 Werkstatt-Chat</span>
            </button>
          </li>
          <li class="sm:hidden menu-title px-2 py-0.5">
            <span class="border-t border-base-content/10 block w-full" />
          </li>

          {/* Navigation & Session */}
          <li x-show="viewMode === 'chat' && activeSession" style="display: none;">
            <button type="button" x-on:click="closeChat">
              <span>✕ Chat schließen</span>
            </button>
          </li>
          <li x-show="viewMode !== 'home'" style="display: none;">
            <button type="button" x-on:click="goHome">
              <span>🏠 Startbildschirm</span>
            </button>
          </li>

          {/* Global Utilities */}
          <li>
            <button type="button" x-on:click="openHelpModal">
              <span>❓ Kurzanleitung &amp; Makros</span>
            </button>
          </li>
          <li>
            <button type="button" x-on:click="openSettingsModal">
              <span>🛠 Einstellungen</span>
            </button>
          </li>
          <li>
            <button type="button" x-on:click="reloadApp">
              <span>↻ Seite neu laden</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </header>
);
