/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ThemeToggle } from "@sleipnir/core";

/** Top-Navbar mit Modus-Switch, Breadcrumbs, View-Controls, TTS, Drucken und Speichern. */
export const NotesHeader = () => (
  <header
    data-headroom="mobile"
    class="navbar bg-base-100 border-b border-base-content/10 px-3 md:px-6 py-2 flex justify-between z-10 min-h-12 gap-2"
  >
    {/* Breadcrumbs & Title */}
    <div class="flex items-center gap-1.5 md:gap-2 truncate min-w-0">
      <button
        type="button"
        x-show="appMode === 'notes'"
        class="btn btn-ghost btn-sm sm:btn-xs btn-square md:hidden shrink-0"
        x-on:click="mobileMenuOpen = !mobileMenuOpen"
        title="Menü öffnen"
      >
        ☰
      </button>

      {/* App Mode Switch: Notizen | Kanban | Daten */}
      <div class="join border border-base-content/20 rounded-lg p-0.5 bg-base-200 shrink-0 mr-1">
        <button
          type="button"
          class="join-item btn btn-xs px-2 font-normal"
          x-bind:class="appMode === 'notes' ? 'btn-primary font-medium' : 'btn-ghost'"
          x-on:click="switchAppMode('notes')"
          title="Notizen-Ansicht"
        >
          📝<span class="hidden sm:inline ml-1">Notizen</span>
        </button>
        <button
          type="button"
          class="join-item btn btn-xs px-2 font-normal"
          x-bind:class="appMode === 'kanban' ? 'btn-primary font-medium' : 'btn-ghost'"
          x-on:click="switchAppMode('kanban')"
          title="Kanban-Boards"
        >
          📋<span class="hidden sm:inline ml-1">Kanban</span>
        </button>
        <button
          type="button"
          class="join-item btn btn-xs px-2 font-normal"
          x-bind:class="appMode === 'collections' ? 'btn-primary font-medium' : 'btn-ghost'"
          x-on:click="switchAppMode('collections')"
          title="Strukturierte Datensammlungen"
        >
          📊<span class="hidden sm:inline ml-1">Daten</span>
        </button>
        <button
          type="button"
          class="join-item btn btn-xs px-2 font-normal"
          x-bind:class="appMode === 'mail' ? 'btn-primary font-medium' : 'btn-ghost'"
          x-on:click="switchAppMode('mail')"
          title="E-Mail-Client (IONOS & Gmail)"
        >
          ✉️<span class="hidden sm:inline ml-1">Mail</span>
        </button>
      </div>

      <span
        x-show="appMode === 'notes'"
        class="text-xs font-mono opacity-50 hidden md:inline"
      >
        Root /
      </span>
      <span
        x-show="appMode === 'notes'"
        class="font-bold text-xs sm:text-sm md:text-base text-base-content truncate"
        x-text="notePath ? notePath : 'Keine Notiz gewählt'"
      >
      </span>
      <span
        x-show="appMode === 'notes' && isDirty"
        class="badge badge-warning badge-xs font-mono shrink-0"
      >
        ungespeichert
      </span>
      <span
        x-show="appMode === 'kanban'"
        class="font-bold text-xs sm:text-sm md:text-base text-base-content truncate"
        x-text="kanbanBoardTitle || 'Kanban'"
        style="display: none;"
      >
      </span>
      <span
        x-show="appMode === 'collections'"
        class="font-bold text-xs sm:text-sm md:text-base text-base-content truncate"
        x-text="activeCollectionTitle || 'Datensammlungen'"
        style="display: none;"
      >
      </span>
      <span
        x-show="appMode === 'mail'"
        class="font-bold text-xs sm:text-sm md:text-base text-base-content truncate"
        x-text="'Mail • ' + getMailAccountLabel()"
        style="display: none;"
      >
      </span>
    </div>

    {/* Right Toolbar Controls */}
    <div class="flex items-center gap-1.5 sm:gap-3 shrink-0">
      {/* View Mode Toggle: Edit | Split | Preview (Notes only) */}
      <div
        x-show="appMode === 'notes'"
        class="join border border-base-content/20 rounded-lg p-0.5 bg-base-200"
      >
        <button
          type="button"
          class="join-item btn btn-xs px-2 sm:px-2.5 font-normal"
          x-bind:class="viewMode === 'edit' ? 'btn-primary font-medium' : 'btn-ghost'"
          x-on:click="viewMode = 'edit'"
          title="Reiner Editor"
        >
          ✏️<span class="hidden sm:inline ml-1">Edit</span>
        </button>
        <button
          type="button"
          class="join-item btn btn-xs px-2.5 font-normal hidden lg:inline-flex"
          x-bind:class="viewMode === 'split' ? 'btn-primary font-medium' : 'btn-ghost'"
          x-on:click="viewMode = 'split'"
          title="Split View (Editor & Vorschau)"
        >
          🌓<span class="ml-1">Split</span>
        </button>
        <button
          type="button"
          class="join-item btn btn-xs px-2 sm:px-2.5 font-normal"
          x-bind:class="viewMode === 'preview' ? 'btn-primary font-medium' : 'btn-ghost'"
          x-on:click="viewMode = 'preview'"
          title="Reine Vorschau"
        >
          👁️<span class="hidden sm:inline ml-1">Preview</span>
        </button>
      </div>

      {/* TTS Read Aloud (Notes only) */}
      <button
        type="button"
        x-show="appMode === 'notes' && notePath"
        class="btn btn-ghost btn-xs sm:btn-sm px-2 gap-1"
        x-bind:class="isSpeakingNote ? 'btn-primary text-primary-content' : ''"
        x-on:click="toggleSpeakNote()"
        x-bind:title="isSpeakingNote ? 'Vorlesen stoppen' : 'Notiz / Geschichte vorlesen (mit Stimmen aus YAML-Header)'"
        style="display: none;"
      >
        <span x-text="isSpeakingNote ? '⏹' : '🔊'" />
        <span class="hidden sm:inline text-xs" x-text="isSpeakingNote ? 'Stopp' : 'Vorlesen'" />
      </button>

      {/* Copy Markdown Note Link (Notes only) */}
      <button
        type="button"
        x-show="appMode === 'notes' && notePath"
        class="btn btn-ghost btn-xs sm:btn-sm px-2 gap-1"
        x-on:click="copyNoteLink()"
        title="Markdown-Link für Kanban/Notizen kopieren"
      >
        🔗<span class="hidden sm:inline text-xs">Link</span>
      </button>

      {/* Print View in New Tab (Notes only) */}
      <button
        type="button"
        x-show="appMode === 'notes' && notePath"
        class="btn btn-ghost btn-xs sm:btn-sm px-2 gap-1"
        x-on:click="openPrintView()"
        title="Druckansicht im neuen Tab öffnen (Light-Theme)"
      >
        🖨️<span class="hidden sm:inline text-xs">Drucken</span>
      </button>

      {/* Save Button (Notes Edit/Split only) */}
      <button
        type="button"
        x-show="appMode === 'notes' && viewMode !== 'preview'"
        class="btn btn-primary btn-sm px-2.5 sm:px-4 gap-1 shadow-sm"
        x-on:click="saveCurrentNote()"
        x-bind:disabled="!notePath || isSaving"
        title="Notiz speichern & formatieren (Strg+S)"
      >
        <span x-show="!isSaving" class="flex items-center gap-1">
          <span class="hidden sm:inline">Speichern</span> 💾
        </span>
        <span
          x-show="isSaving"
          class="loading loading-spinner loading-xs"
        >
        </span>
      </button>

      {/* Quick Add Card (Kanban only) */}
      <button
        type="button"
        x-show="appMode === 'kanban'"
        class="btn btn-primary btn-sm px-2.5 sm:px-4 gap-1 shadow-sm"
        x-on:click="openKanbanCardModal(null, activeKanbanColumn)"
        style="display: none;"
      >
        + <span class="hidden sm:inline">Karte</span>
      </button>

      {/* Quick Add Entry (Collections only) */}
      <button
        type="button"
        x-show="appMode === 'collections' && activeCollectionId"
        class="btn btn-primary btn-sm px-2.5 sm:px-4 gap-1 shadow-sm"
        x-on:click="openCollectionEntryModal(null)"
        style="display: none;"
      >
        + <span class="hidden sm:inline">Eintrag</span>
      </button>

      {/* Theme Toggle */}
      <ThemeToggle />
    </div>
  </header>
);
