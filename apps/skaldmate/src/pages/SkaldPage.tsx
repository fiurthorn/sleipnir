/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { LOGO_WORDMARK, LOGO_WORDMARK_LIGHT, MateSwitcher, ModelSelect, ThemeToggle } from "@sleipnir/core";
import { AppModeSwitch } from "./AppModeSwitch.tsx";
import { FreeChatView } from "./FreeChatView.tsx";

const VoiceConfigFields = ({ form }: { form: string }) => (
  <div class="flex flex-col gap-2 p-2.5 rounded-lg bg-base-100/60 border border-base-content/10">
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <label class="flex flex-col gap-1">
        <span class="label-text text-xs">Geschlecht (Fallback)</span>
        <select class="select select-xs select-bordered w-full" x-model={`${form}.voiceGender`}>
          <option value="">(Automatisch)</option>
          <option value="female">Weiblich</option>
          <option value="male">Männlich</option>
        </select>
      </label>
      <div class="flex flex-col gap-1">
        <span class="label-text text-xs">Stimme (alle Engines)</span>
        <div class="flex items-center gap-1">
          <select
            class="select select-xs select-bordered flex-1 min-w-0"
            x-bind:value={`getVoiceSelectValue(${form})`}
            x-on:change={`setVoiceSelectValue(${form}, $event.target.value)`}
          >
            <option value="">Standard (Browser / Global)</option>
            <optgroup label="Supertonic (Lokal)" x-show="ttsSupertonicVoices.length > 0">
              <template x-for="v in ttsSupertonicVoices" x-bind:key="'vc-st-' + v.id">
                <option
                  x-bind:value="'supertonic:' + v.id"
                  x-bind:selected={`getVoiceSelectValue(${form}) === 'supertonic:' + v.id`}
                  x-text="v.name"
                />
              </template>
            </optgroup>
            <optgroup label="Browser (System)" x-show="availableVoices.length > 0">
              <template x-for="v in availableVoices" x-bind:key="'vc-br-' + v.uri">
                <option
                  x-bind:value="'browser:' + v.uri"
                  x-bind:selected={`getVoiceSelectValue(${form}) === 'browser:' + v.uri`}
                  x-text="v.name + (v.lang ? ' (' + v.lang + ')' : '')"
                />
              </template>
            </optgroup>
          </select>
          <button
            type="button"
            class="btn btn-xs btn-outline shrink-0"
            title="Stimme testen"
            x-on:click={`previewFormVoice(${form})`}
          >
            🔊
          </button>
        </div>
      </div>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
      <label class="flex items-center gap-2">
        <span class="text-[11px] opacity-75 shrink-0 w-11">Tempo</span>
        <input
          type="range"
          min="0.6"
          max="1.5"
          step="0.05"
          class="range range-xs flex-1"
          x-bind:value={`getFormVoiceParam(${form}, 'speed')`}
          x-on:input={`setFormVoiceParam(${form}, 'speed', $event.target.value)`}
        />
        <span class="text-[11px] font-mono w-10 text-right shrink-0" x-text={`formatTtsRate(getFormVoiceParam(${form}, 'speed'))`} />
      </label>
      <label class="flex items-center gap-2">
        <span class="text-[11px] opacity-75 shrink-0 w-11">Höhe</span>
        <input
          type="range"
          min="0.7"
          max="1.4"
          step="0.05"
          class="range range-xs flex-1"
          x-bind:value={`getFormVoiceParam(${form}, 'pitch')`}
          x-on:input={`setFormVoiceParam(${form}, 'pitch', $event.target.value)`}
        />
        <span class="text-[11px] font-mono w-10 text-right shrink-0" x-text={`formatTtsRate(getFormVoiceParam(${form}, 'pitch'))`} />
      </label>
    </div>
  </div>
);

export const SkaldPage = () => {
  return (
    <div class="flex flex-col h-dvh overflow-hidden bg-base-100">
      <MateSwitcher current="skald" />
      <div
        x-data="skaldmate"
        x-show="$store.skaldApp.mode === 'skald'"
        x-on:click="closeMessageMenu"
        class="flex flex-1 min-h-0 overflow-hidden relative"
      >
        {/* Mobile Backdrop */}
        <div
          x-show="mobileMenuOpen"
          x-on:click="closeMobileMenu"
          class="fixed inset-0 bg-black/50 z-40 md:hidden"
          style="display: none;"
        />

        {/* SIDEBAR */}
        <aside
          class="w-full md:w-80 bg-base-200 border-r border-base-content/10 flex flex-col z-50 md:z-10 md:relative"
          x-bind:class="mobileMenuOpen ? 'fixed inset-y-0 left-0 shadow-2xl flex' : 'hidden md:flex'"
        >
          <div class="px-4 py-3 border-b border-base-content/10 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <img
                src={LOGO_WORDMARK}
                alt="fiurthorn"
                class="h-6 w-auto"
                x-show="$store.theme.mode === 'dark'"
                style="display: none;"
              />
              <img
                src={LOGO_WORDMARK_LIGHT}
                alt="fiurthorn"
                class="h-6 w-auto"
                x-show="$store.theme.mode !== 'dark'"
              />
              <span class="badge badge-primary badge-outline font-mono text-[10px]">Skaldmate</span>
            </div>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-square md:hidden"
              x-on:click="closeMobileMenu"
              title="Menü schließen"
            >
              ✕
            </button>
          </div>

          {/* Navigation: Kompaktes 3x2 Tab-Grid für Mobile & Desktop */}
          <div class="grid grid-cols-3 gap-1 p-2 border-b border-base-content/10 bg-base-200/60">
            <button
              type="button"
              class="btn btn-xs justify-start gap-1.5 px-2 font-medium"
              x-bind:class="sidebarTab === 'sessions' ? 'btn-primary shadow-sm' : 'btn-ghost bg-base-100/50'"
              x-on:click="setTabSessions"
            >
              <span>💬</span>
              <span class="truncate">Chats</span>
            </button>
            <button
              type="button"
              class="btn btn-xs justify-start gap-1.5 px-2 font-medium"
              x-bind:class="sidebarTab === 'scenes' ? 'btn-primary shadow-sm' : 'btn-ghost bg-base-100/50'"
              x-on:click="setTabScenes"
            >
              <span>🎬</span>
              <span class="truncate">Szenen</span>
            </button>
            <button
              type="button"
              class="btn btn-xs justify-start gap-1.5 px-2 font-medium"
              x-bind:class="sidebarTab === 'characters' ? 'btn-primary shadow-sm' : 'btn-ghost bg-base-100/50'"
              x-on:click="setTabCharacters"
            >
              <span>🧑</span>
              <span class="truncate">Figuren</span>
            </button>
            <button
              type="button"
              class="btn btn-xs justify-start gap-1.5 px-2 font-medium"
              x-bind:class="sidebarTab === 'personas' ? 'btn-primary shadow-sm' : 'btn-ghost bg-base-100/50'"
              x-on:click="setTabPersonas"
            >
              <span>🎭</span>
              <span class="truncate">Ich</span>
            </button>
            <button
              type="button"
              class="btn btn-xs justify-start gap-1.5 px-2 font-medium"
              x-bind:class="sidebarTab === 'locations' ? 'btn-primary shadow-sm' : 'btn-ghost bg-base-100/50'"
              x-on:click="setTabLocations"
            >
              <span>📍</span>
              <span class="truncate">Orte</span>
            </button>
            <button
              type="button"
              class="btn btn-xs justify-start gap-1.5 px-2 font-medium"
              x-bind:class="sidebarTab === 'gamemasters' ? 'btn-primary shadow-sm' : 'btn-ghost bg-base-100/50'"
              x-on:click="setTabGameMasters"
            >
              <span>🎙</span>
              <span class="truncate">Leiter</span>
            </button>
          </div>

          {/* Sidebar Content */}
          <div class="flex-1 overflow-y-auto p-3 space-y-2">
            {/* TAB: CHATS */}
            <div x-show="sidebarTab === 'sessions'" class="space-y-2">
              <button
                type="button"
                class="btn btn-primary btn-sm w-full"
                x-on:click="openNewSession"
              >
                + Neuer Chat
              </button>
              <template x-for="s in sessions" x-bind:key="s.id">
                <div
                  class="flex items-center justify-between px-3 py-2 rounded-lg text-sm cursor-pointer transition"
                  x-bind:class="activeSession && activeSession.id === s.id ? 'bg-primary text-primary-content font-medium' : 'hover:bg-base-300'"
                  x-bind:data-id="s.id"
                  x-on:click="selectSession"
                >
                  <span class="truncate" x-text="s.title" />
                </div>
              </template>
            </div>

            {/* TAB: SZENEN (VORLAGEN) */}
            <div x-show="sidebarTab === 'scenes'" class="space-y-2" style="display: none;">
              <button type="button" class="btn btn-outline btn-xs w-full" x-on:click="newSceneForm">
                + Neue Szene
              </button>
              <template x-for="sc in scenes" x-bind:key="sc.id">
                <div
                  class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-base-300 cursor-pointer text-sm"
                  x-bind:data-id="sc.id"
                  x-on:click="editSceneItem"
                >
                  <div class="min-w-0">
                    <div class="truncate font-medium" x-text="sc.title" />
                  </div>
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs h-7 min-h-0 px-2 text-primary shrink-0"
                    title="Neuen Chat aus dieser Szene starten"
                    x-bind:data-id="sc.id"
                    x-bind:disabled="sceneStartLoading"
                    x-on:click="startChatFromScene"
                  >
                    ▶ Start
                  </button>
                </div>
              </template>
              <p x-show="scenes.length === 0" class="text-xs opacity-60 px-1 pt-1">
                Noch keine Szenen gespeichert. Lege eine Vorlage an, um daraus beliebig viele Chats zu starten.
              </p>
            </div>

            {/* TAB: CHARAKTERE */}
            <div x-show="sidebarTab === 'characters'" class="space-y-2" style="display: none;">
              <button type="button" class="btn btn-outline btn-xs w-full" x-on:click="newCharacterForm">
                + Neuer Charakter
              </button>
              <div
                x-show="availableCharacterTags.length > 0"
                class="flex flex-col gap-1.5 pb-1.5 border-b border-base-content/10"
                style="display: none;"
              >
                <div class="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider opacity-60 px-0.5">
                  <span>🏷️ Tags</span>
                  <button
                    type="button"
                    x-show="selectedCharTag"
                    x-on:click="clearCharTagFilter()"
                    class="text-primary hover:underline font-mono normal-case cursor-pointer"
                  >
                    Filter zurücksetzen
                  </button>
                </div>
                <div class="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-1">
                  <template x-for="tagItem in availableCharacterTags" x-bind:key="tagItem.tag">
                    <button
                      type="button"
                      x-on:click="toggleCharTagFilter(tagItem.tag)"
                      class="badge badge-sm md:badge-xs cursor-pointer gap-1 transition"
                      x-bind:class="selectedCharTag === tagItem.tag ? (isNsfwCharTag(tagItem.tag) ? 'badge-error text-error-content' : 'badge-primary') : (isNsfwCharTag(tagItem.tag) ? 'badge-error badge-outline' : 'badge-ghost border-base-content/15 hover:border-primary/50')"
                    >
                      <span x-text="tagItem.tag" />
                      <span class="opacity-60 font-mono text-[9px]" x-text="tagItem.count" />
                    </button>
                  </template>
                </div>
              </div>
              <template x-for="c in filteredCharacters" x-bind:key="c.id">
                <div
                  class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-base-300 cursor-pointer text-sm"
                  x-bind:data-id="c.id"
                  x-on:click="editCharacterItem"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <img
                      x-show="c.portraitFile"
                      x-bind:src="c.portraitFile ? ('./api/assets/' + c.portraitFile) : ''"
                      class="w-7 h-7 rounded-lg object-cover shrink-0"
                      style="display: none;"
                    />
                    <span class="truncate" x-text="c.name" />
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span class="text-[10px] opacity-60 truncate max-w-[80px]" x-text="c.role" />
                    <button
                      x-show="activeSession && !(activeSession.characterIds || []).includes(c.id)"
                      type="button"
                      class="btn btn-ghost btn-xs h-6 min-h-0 px-1.5 text-primary"
                      title="Zur aktuellen Szene hinzufügen"
                      x-bind:data-id="c.id"
                      x-on:click="addCharacterToActiveSession"
                      style="display: none;"
                    >
                      +
                    </button>
                    <span
                      x-show="activeSession && (activeSession.characterIds || []).includes(c.id)"
                      class="text-[11px] text-success px-1"
                      title="Bereits in der aktuellen Szene"
                      style="display: none;"
                    >
                      ✓
                    </span>
                  </div>
                </div>
              </template>
            </div>

            {/* TAB: PERSONAS */}
            <div x-show="sidebarTab === 'personas'" class="space-y-2" style="display: none;">
              <button type="button" class="btn btn-outline btn-xs w-full" x-on:click="newPersonaForm">
                + Neue eigene Persona
              </button>
              <template x-for="p in personas" x-bind:key="p.id">
                <div
                  class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-base-300 cursor-pointer text-sm"
                  x-bind:data-id="p.id"
                  x-on:click="editPersonaItem"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <img
                      x-show="p.portraitFile"
                      x-bind:src="p.portraitFile ? ('./api/assets/' + p.portraitFile) : ''"
                      class="w-7 h-7 rounded-lg object-cover shrink-0"
                      style="display: none;"
                    />
                    <span class="truncate" x-text="(p.isDefault ? '★ ' : '') + p.name" />
                  </div>
                  <span class="text-[10px] opacity-60 truncate" x-text="p.role" />
                </div>
              </template>
            </div>

            {/* TAB: ORTE (BAUM) */}
            <div x-show="sidebarTab === 'locations'" class="space-y-1.5" style="display: none;">
              <button type="button" class="btn btn-outline btn-xs w-full mb-1" x-on:click="newLocationForm">
                + Neuer Ort
              </button>
              <template x-for="l in locationTree" x-bind:key="l.id">
                <div
                  class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-base-300 cursor-pointer text-sm"
                  x-bind:style="'padding-left: ' + (10 + l.depth * 14) + 'px'"
                  x-bind:data-id="l.id"
                  x-on:click="editLocationItem"
                >
                  <span class="truncate" x-text="(l.depth > 0 ? '└─ ' : '📍 ') + l.name" />
                  <span
                    x-show="l.residentIds && l.residentIds.length > 0"
                    class="badge badge-xs badge-ghost font-mono"
                    x-text="l.residentIds ? l.residentIds.length + ' vor Ort' : ''"
                    style="display: none;"
                  />
                </div>
              </template>
            </div>

            {/* TAB: SPIELLEITER */}
            <div x-show="sidebarTab === 'gamemasters'" class="space-y-2" style="display: none;">
              <button type="button" class="btn btn-outline btn-xs w-full" x-on:click="newGmForm">
                + Neuer Spielleiter
              </button>
              <template x-for="g in gameMasters" x-bind:key="g.id">
                <div
                  class="flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-base-300 cursor-pointer text-sm"
                  x-bind:data-id="g.id"
                  x-on:click="editGmItem"
                >
                  <span class="truncate" x-text="'🎭 ' + g.name" />
                  <span class="text-[10px] opacity-60" x-text="g.style" />
                </div>
              </template>
            </div>
          </div>
        </aside>

        {/* MAIN AREA */}
        <main class="flex-1 min-h-0 flex flex-col overflow-hidden bg-base-100">
          {/* Top Bar (auto-hides on scroll down in chat, reappears on scroll up) */}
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

          {/* VIEW 0: STARTBILDSCHIRM (HOME) */}
          <section x-show="viewMode === 'home'" class="flex-1 overflow-y-auto p-4 md:p-6">
            <div class="max-w-4xl mx-auto flex flex-col gap-6">
              <div class="card bg-base-200 border border-base-content/10 shadow-sm">
                <div class="card-body gap-4">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 class="text-xl sm:text-2xl font-bold">Willkommen bei Skaldmate</h1>
                      <p class="text-xs sm:text-sm opacity-70 mt-0.5">
                        Wähle einen laufenden Chat, starte eine Szene oder verwalte Charaktere &amp; Orte.
                      </p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" class="btn btn-primary btn-sm" x-on:click="openNewSession">
                        + Neuer Chat
                      </button>
                      <button type="button" class="btn btn-outline btn-sm" x-on:click="toggleWorkshop">
                        🧠 Werkstatt
                      </button>
                    </div>
                  </div>

                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <button
                      type="button"
                      class="btn btn-sm btn-ghost bg-base-100 border border-base-content/10 justify-start gap-2"
                      x-on:click="newCharacterForm"
                    >
                      <span>+</span>
                      <span>Charakter</span>
                      <span class="badge badge-xs badge-ghost ml-auto" x-text="characters.length" />
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-ghost bg-base-100 border border-base-content/10 justify-start gap-2"
                      x-on:click="newLocationForm"
                    >
                      <span>+</span>
                      <span>Ort</span>
                      <span class="badge badge-xs badge-ghost ml-auto" x-text="locations.length" />
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-ghost bg-base-100 border border-base-content/10 justify-start gap-2"
                      x-on:click="newSceneForm"
                    >
                      <span>+</span>
                      <span>Szene</span>
                      <span class="badge badge-xs badge-ghost ml-auto" x-text="scenes.length" />
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-ghost bg-base-100 border border-base-content/10 justify-start gap-2"
                      x-on:click="newPersonaForm"
                    >
                      <span>+</span>
                      <span>Persona</span>
                      <span class="badge badge-xs badge-ghost ml-auto" x-text="personas.length" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Letzte Chats */}
              <div x-show="sessions.length > 0" class="flex flex-col gap-2.5" style="display: none;">
                <h2 class="text-xs font-semibold uppercase tracking-wider opacity-60 px-1">
                  Laufende Chats
                </h2>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <template x-for="s in sessions.slice(0, 6)" x-bind:key="s.id">
                    <button
                      type="button"
                      class="card bg-base-200/70 hover:bg-base-200 border border-base-content/10 text-left transition cursor-pointer"
                      x-bind:data-id="s.id"
                      x-on:click="selectSession"
                    >
                      <div class="card-body p-3.5 gap-1">
                        <div class="flex items-center justify-between gap-2">
                          <span class="font-semibold text-sm truncate" x-text="s.title" />
                          <span class="badge badge-xs badge-ghost font-mono shrink-0" x-text="s.messages.length + ' Msg'" />
                        </div>
                        <span class="text-xs opacity-65 truncate" x-text="s.sceneState || 'Fortsetzen...'" />
                      </div>
                    </button>
                  </template>
                </div>
              </div>

              {/* Szenen-Vorlagen */}
              <div x-show="scenes.length > 0" class="flex flex-col gap-2.5" style="display: none;">
                <h2 class="text-xs font-semibold uppercase tracking-wider opacity-60 px-1">
                  Szenen-Vorlagen (Schnellstart)
                </h2>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <template x-for="sc in scenes.slice(0, 6)" x-bind:key="sc.id">
                    <div class="card bg-base-200/70 border border-base-content/10">
                      <div class="card-body p-3.5 flex-row items-center justify-between gap-3">
                        <div class="min-w-0">
                          <div class="font-semibold text-sm truncate" x-text="sc.title" />
                          <div class="text-xs opacity-65 truncate" x-text="sc.sceneState || 'Szene starten'" />
                        </div>
                        <button
                          type="button"
                          class="btn btn-xs btn-primary shrink-0"
                          x-bind:data-id="sc.id"
                          x-on:click="startChatFromScene"
                        >
                          ▶ Starten
                        </button>
                      </div>
                    </div>
                  </template>
                </div>
              </div>
            </div>
          </section>

          {/* VIEW A: ENTITY EDITOR */}
          <section x-show="viewMode === 'editor'" class="flex-1 overflow-y-auto p-4 md:p-6" style="display: none;">
            <div class="max-w-2xl mx-auto card bg-base-200 border border-base-content/10">
              <div class="card-body gap-3">
                {/* Character Editor */}
                <template x-if="editorType === 'character'">
                  <form x-on:submit="saveCharacterForm" class="flex flex-col gap-3">
                    <div class="flex flex-wrap justify-between items-center gap-2">
                      <h2 class="font-bold text-lg">Charakter</h2>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <button
                          x-show="charForm.id"
                          type="button"
                          class="btn btn-xs btn-ghost font-mono opacity-70 hover:opacity-100"
                          x-bind:title="'ID kopieren: ' + charForm.id"
                          x-on:click="copyEntityId(charForm.id)"
                          style="display: none;"
                        >
                          <span x-text="copiedId === charForm.id ? '✓ Kopiert' : '📋 ID'" />
                        </button>
                        <label
                          x-show="charForm.id"
                          class="btn btn-xs btn-outline cursor-pointer"
                          title="Bild vom Gerät hochladen"
                        >
                          <span>📤 Hochladen</span>
                          <input
                            type="file"
                            accept="image/*"
                            class="hidden"
                            x-on:change="uploadEntityImage('characters', charForm.id, 'portrait', $event)"
                          />
                        </label>
                        <button
                          x-show="charForm.id"
                          type="button"
                          class="btn btn-xs btn-outline"
                          x-bind:disabled="portraitLoading"
                          x-on:click="generatePortrait"
                        >
                          <span x-show="portraitLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                          <span x-text="charForm.portraitFile ? '🖼 Neues Porträt' : '🖼 Porträt generieren'" />
                        </button>
                      </div>
                    </div>
                    <div x-show="charForm.portraitFile" class="flex items-center gap-3" style="display: none;">
                      <div class="relative inline-block">
                        <img
                          x-bind:src="charForm.portraitFile ? './api/assets/' + charForm.portraitFile : ''"
                          class="w-20 h-20 rounded-xl object-cover border border-base-content/15 cursor-pointer"
                          x-on:click="openImageLightbox('characters', charForm.id, charForm.portraitFile, 'portrait')"
                          title="Großansicht öffnen"
                        />
                        <button
                          type="button"
                          class="btn btn-circle btn-xs btn-error absolute -top-2 -right-2 shadow"
                          title="Aktives Porträt entfernen"
                          aria-label="Aktives Porträt entfernen"
                          x-on:click="deletePortrait"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Name</span>
                        <input type="text" placeholder="z. B. Lena" class="input input-sm input-bordered w-full" x-model="charForm.name" required />
                      </label>
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Rolle</span>
                        <input
                          type="text"
                          placeholder="z. B. Nachbarin, Detektiv, Waldläufer"
                          class="input input-sm input-bordered w-full"
                          x-model="charForm.role"
                        />
                      </label>
                    </div>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Clan / Zugehörigkeit (optional, informativ)</span>
                      <input
                        type="text"
                        placeholder="z. B. Haus Nightshade, Schattenklingen, Familie"
                        class="input input-sm input-bordered w-full"
                        x-model="charForm.clan"
                      />
                    </label>
                    <div class="flex flex-col gap-1.5 w-full">
                      <span class="label-text text-xs">🏷️ Tags</span>
                      <div class="flex flex-wrap items-center gap-1.5" x-show="(charForm.tags || []).length > 0" style="display: none;">
                        <template x-for="tag in (charForm.tags || [])" x-bind:key="tag">
                          <span
                            class="badge badge-sm gap-1"
                            x-bind:class="isNsfwCharTag(tag) ? 'badge-error text-error-content' : 'badge-primary badge-outline'"
                          >
                            <span x-text="tag" />
                            <button
                              type="button"
                              class="hover:opacity-70 cursor-pointer font-bold"
                              title="Tag entfernen"
                              x-on:click="removeCharTag(tag)"
                            >
                              ×
                            </button>
                          </span>
                        </template>
                      </div>
                      <div class="flex gap-2">
                        <input
                          type="text"
                          placeholder="Tag eingeben (z. B. fantasy, nsfw, naga)..."
                          class="input input-sm input-bordered flex-1"
                          x-model="charTagInput"
                          x-on:keydown="handleCharTagKeydown"
                        />
                        <button type="button" class="btn btn-sm btn-outline" x-on:click="addCharTagFromInput">+</button>
                      </div>
                      <div
                        class="flex flex-wrap items-center gap-1 pt-0.5"
                        x-show="suggestedCharTags.length > 0"
                        style="display: none;"
                      >
                        <span class="text-[11px] opacity-60 mr-1">Vorschläge:</span>
                        <template x-for="tagItem in suggestedCharTags" x-bind:key="tagItem.tag">
                          <button
                            type="button"
                            class="badge badge-xs cursor-pointer transition"
                            x-bind:class="isNsfwCharTag(tagItem.tag) ? 'badge-error badge-outline' : 'badge-ghost border-base-content/20 hover:border-primary'"
                            x-on:click="addCharTag(tagItem.tag)"
                            x-text="'+ ' + tagItem.tag"
                          />
                        </template>
                      </div>
                    </div>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Aussehen</span>
                      <textarea
                        rows={2}
                        placeholder="Optik, Kleidung, markante Merkmale"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="charForm.appearance"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Charakterzüge &amp; Persönlichkeit</span>
                      <textarea
                        rows={2}
                        placeholder="Wie verhält sich der Charakter? Stärken, Macken, Temperament"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="charForm.personality"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Ziele &amp; Motivation</span>
                      <textarea
                        rows={2}
                        placeholder="Was will der Charakter erreichen?"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="charForm.goals"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Sprechstil</span>
                      <input
                        type="text"
                        placeholder="z. B. direkt, sarkastisch, ruhig, bildhaft"
                        class="input input-sm input-bordered w-full"
                        x-model="charForm.speechStyle"
                      />
                    </label>
                    <div class="flex flex-col gap-1.5 w-full">
                      <span class="label-text text-xs">Inventar / Ausrüstung (optional)</span>
                      <div class="flex flex-wrap items-center gap-1.5" x-show="(charForm.inventory || []).length > 0" style="display: none;">
                        <template x-for="invItem in (charForm.inventory || [])" x-bind:key="invItem">
                          <span class="badge badge-sm badge-secondary badge-outline gap-1">
                            <span x-text="invItem" />
                            <button
                              type="button"
                              class="hover:opacity-70 cursor-pointer font-bold"
                              title="Gegenstand entfernen"
                              x-on:click="removeCharInventory(invItem)"
                            >
                              ×
                            </button>
                          </span>
                        </template>
                      </div>
                      <div class="flex gap-2">
                        <input
                          type="text"
                          placeholder="Gegenstand (z. B. Bogen, Köcher)..."
                          class="input input-sm input-bordered flex-1"
                          x-model="charInventoryInput"
                          x-on:keydown="handleCharInventoryKeydown"
                        />
                        <button type="button" class="btn btn-sm btn-outline" x-on:click="addCharInventoryFromInput">+</button>
                      </div>
                    </div>
                    <VoiceConfigFields form="charForm" />
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Erster Auftritt / Begrüßung (optional)</span>
                      <textarea
                        rows={2}
                        placeholder="Was sagt oder tut der Charakter bei der Szenen-Initialisierung?"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="charForm.greeting"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Typische Beispielsätze / Zitate</span>
                      <textarea
                        rows={2}
                        placeholder="z. B. ‚Spar dir die Ausreden, ich hab’s genau gesehen.‘"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="charForm.exampleDialogue"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Beziehungen zu anderen Charakteren</span>
                      <textarea
                        rows={2}
                        placeholder="z. B. Misstraut dem Kommissar, kennt Stefan aus der Nachbarschaft"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="charForm.relationships"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Porträt-Prompt (optional, wird sonst automatisch gebaut)</span>
                      <textarea
                        rows={2}
                        placeholder="Englischer oder deutscher Bild-Prompt für die Porträt-Generierung..."
                        class="textarea textarea-sm textarea-bordered font-mono text-xs w-full"
                        x-model="charForm.portraitPrompt"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Eigenes Modell (optional)</span>
                      <ModelSelect
                        groupsExpr="textModelGroups"
                        xModel="charForm.modelId"
                        emptyLabel="(Szenen-Standardmodell verwenden)"
                      />
                    </label>
                    <div
                      x-show="charForm.gallery && charForm.gallery.length > 0"
                      class="flex flex-col gap-1.5 pt-2 border-t border-base-content/10"
                      style="display: none;"
                    >
                      <span class="label-text text-xs opacity-70">Bild-Archiv (Klick für Großansicht &amp; Auswahl)</span>
                      <div class="flex flex-wrap gap-2">
                        <template x-for="g in (charForm.gallery || [])" x-bind:key="g.fileName">
                          <div class="relative group w-[75px] h-[75px]">
                            <button
                              type="button"
                              class="w-[75px] h-[75px] rounded-lg overflow-hidden border transition-all block"
                              x-bind:class="charForm.portraitFile === g.fileName ? 'border-primary ring-2 ring-primary/40' : 'border-base-content/15 hover:border-primary/60'"
                              x-on:click="openImageLightbox('characters', charForm.id, g.fileName, g.kind || 'portrait', g.label)"
                              x-bind:title="g.label || 'Im Overlay öffnen'"
                            >
                              <img
                                x-bind:src="'./api/assets/' + g.fileName"
                                class="w-[75px] h-[75px] object-cover"
                              />
                            </button>
                            <button
                              type="button"
                              class="btn btn-circle btn-xs btn-error absolute -top-1.5 -right-1.5 opacity-0 group-hover:opacity-100 transition-opacity shadow scale-75"
                              title="Aus Archiv löschen"
                              x-on:click="deleteEntityImage('characters', charForm.id, g.fileName)"
                            >
                              ✕
                            </button>
                          </div>
                        </template>
                      </div>
                    </div>
                    <div class="flex justify-end gap-2 pt-2">
                      <button x-show="charForm.id" type="button" class="btn btn-xs btn-error btn-outline mr-auto" x-on:click="deleteCharacterForm">
                        Löschen
                      </button>
                      <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeEditor">Abbrechen</button>
                      <button type="submit" class="btn btn-xs btn-primary">Speichern</button>
                    </div>
                  </form>
                </template>

                {/* Persona Editor */}
                <template x-if="editorType === 'persona'">
                  <form x-on:submit="savePersonaForm" class="flex flex-col gap-3">
                    <div class="flex flex-wrap justify-between items-center gap-2">
                      <h2 class="font-bold text-lg">Meine Persona</h2>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <button
                          x-show="personaForm.id"
                          type="button"
                          class="btn btn-xs btn-ghost font-mono opacity-70 hover:opacity-100"
                          x-bind:title="'ID kopieren: ' + personaForm.id"
                          x-on:click="copyEntityId(personaForm.id)"
                          style="display: none;"
                        >
                          <span x-text="copiedId === personaForm.id ? '✓ Kopiert' : '📋 ID'" />
                        </button>
                        <label
                          x-show="personaForm.id"
                          class="btn btn-xs btn-outline cursor-pointer"
                          title="Bild vom Gerät hochladen"
                        >
                          <span>📤 Hochladen</span>
                          <input
                            type="file"
                            accept="image/*"
                            class="hidden"
                            x-on:change="uploadEntityImage('personas', personaForm.id, 'portrait', $event)"
                          />
                        </label>
                        <button
                          x-show="personaForm.id"
                          type="button"
                          class="btn btn-xs btn-outline"
                          x-bind:disabled="personaPortraitLoading"
                          x-on:click="generatePersonaPortrait"
                        >
                          <span x-show="personaPortraitLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                          <span x-text="personaForm.portraitFile ? '🖼 Neues Porträt' : '🖼 Porträt generieren'" />
                        </button>
                      </div>
                    </div>
                    <div x-show="personaForm.portraitFile" class="flex items-center gap-3" style="display: none;">
                      <div class="relative inline-block">
                        <img
                          x-bind:src="personaForm.portraitFile ? './api/assets/' + personaForm.portraitFile : ''"
                          class="w-20 h-20 rounded-xl object-cover border border-base-content/15 cursor-pointer"
                          x-on:click="openImageLightbox('personas', personaForm.id, personaForm.portraitFile, 'portrait')"
                          title="Großansicht öffnen"
                        />
                        <button
                          type="button"
                          class="btn btn-circle btn-xs btn-error absolute -top-2 -right-2 shadow"
                          title="Aktives Porträt entfernen"
                          aria-label="Aktives Porträt entfernen"
                          x-on:click="deletePersonaPortrait"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Name in der Geschichte</span>
                      <input
                        type="text"
                        placeholder="z. B. Stefan"
                        class="input input-sm input-bordered w-full"
                        x-model="personaForm.name"
                        required
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Rolle</span>
                      <input
                        type="text"
                        placeholder="z. B. Reisender, Ermittler, Nachbar"
                        class="input input-sm input-bordered w-full"
                        x-model="personaForm.role"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Aussehen</span>
                      <textarea
                        rows={2}
                        placeholder="Optik, Kleidung, markante Merkmale"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="personaForm.appearance"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Eigenschaften &amp; Charakterzüge</span>
                      <textarea
                        rows={2}
                        placeholder="Stärken, Schwächen, Auftreten"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="personaForm.traits"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Hintergrund</span>
                      <textarea
                        rows={2}
                        placeholder="Kurze Vorgeschichte / Motivation"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="personaForm.background"
                      />
                    </label>
                    <VoiceConfigFields form="personaForm" />
                    <label class="label cursor-pointer justify-start gap-2 pt-1">
                      <input type="checkbox" class="checkbox checkbox-xs checkbox-primary" x-model="personaForm.isDefault" />
                      <span class="label-text text-xs">Als Standard-Persona für neue Szenen verwenden</span>
                    </label>
                    <div
                      x-show="personaForm.gallery && personaForm.gallery.length > 0"
                      class="flex flex-col gap-1.5 pt-2 border-t border-base-content/10"
                      style="display: none;"
                    >
                      <span class="label-text text-xs opacity-70">Bild-Archiv (Klick für Großansicht &amp; Auswahl)</span>
                      <div class="flex flex-wrap gap-2">
                        <template x-for="g in (personaForm.gallery || [])" x-bind:key="g.fileName">
                          <div class="relative group w-[75px] h-[75px]">
                            <button
                              type="button"
                              class="w-[75px] h-[75px] rounded-lg overflow-hidden border transition-all block"
                              x-bind:class="personaForm.portraitFile === g.fileName ? 'border-primary ring-2 ring-primary/40' : 'border-base-content/15 hover:border-primary/60'"
                              x-on:click="openImageLightbox('personas', personaForm.id, g.fileName, g.kind || 'portrait', g.label)"
                              x-bind:title="g.label || 'Im Overlay öffnen'"
                            >
                              <img
                                x-bind:src="'./api/assets/' + g.fileName"
                                class="w-[75px] h-[75px] object-cover"
                              />
                            </button>
                            <button
                              type="button"
                              class="btn btn-circle btn-xs btn-error absolute -top-1.5 -right-1.5 opacity-0 group-hover:opacity-100 transition-opacity shadow scale-75"
                              title="Aus Archiv löschen"
                              x-on:click="deleteEntityImage('personas', personaForm.id, g.fileName)"
                            >
                              ✕
                            </button>
                          </div>
                        </template>
                      </div>
                    </div>
                    <div class="flex justify-end gap-2 pt-2">
                      <button x-show="personaForm.id" type="button" class="btn btn-xs btn-error btn-outline mr-auto" x-on:click="deletePersonaForm">
                        Löschen
                      </button>
                      <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeEditor">Abbrechen</button>
                      <button type="submit" class="btn btn-xs btn-primary">Speichern</button>
                    </div>
                  </form>
                </template>

                {/* Location Editor */}
                <template x-if="editorType === 'location'">
                  <form x-on:submit="saveLocationForm" class="flex flex-col gap-3">
                    <div class="flex flex-wrap justify-between items-center gap-2">
                      <h2 class="font-bold text-lg">Ort / Location</h2>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <button
                          x-show="locationForm.id"
                          type="button"
                          class="btn btn-xs btn-ghost font-mono opacity-70 hover:opacity-100"
                          x-bind:title="'ID kopieren: ' + locationForm.id"
                          x-on:click="copyEntityId(locationForm.id)"
                          style="display: none;"
                        >
                          <span x-text="copiedId === locationForm.id ? '✓ Kopiert' : '📋 ID'" />
                        </button>
                        <button
                          type="button"
                          class="btn btn-xs btn-outline"
                          x-bind:disabled="locationElaborateLoading || !locationForm.name"
                          x-on:click="elaborateLocationMap"
                          title="Ortsbeschreibung & Karten-Layout mit Text-KI ausarbeiten"
                        >
                          <span x-show="locationElaborateLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                          <span>✨ Lage &amp; Beschreibung</span>
                        </button>
                        <label
                          x-show="locationForm.id"
                          class="btn btn-xs btn-outline cursor-pointer"
                          title="Ortsbild hochladen"
                        >
                          <span>📤 Bild</span>
                          <input
                            type="file"
                            accept="image/*"
                            class="hidden"
                            x-on:change="uploadEntityImage('locations', locationForm.id, 'image', $event)"
                          />
                        </label>
                        <button
                          x-show="locationForm.id"
                          type="button"
                          class="btn btn-xs btn-outline"
                          x-bind:disabled="locationImageLoading"
                          x-on:click="generateLocationImage"
                        >
                          <span x-show="locationImageLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                          <span>🖼 Ortsbild</span>
                        </button>
                        <label
                          x-show="locationForm.id"
                          class="btn btn-xs btn-outline btn-primary cursor-pointer"
                          title="Landkarte / Raumskizze hochladen"
                        >
                          <span>📤 Karte/Skizze</span>
                          <input
                            type="file"
                            accept="image/*"
                            class="hidden"
                            x-on:change="uploadEntityImage('locations', locationForm.id, 'map', $event)"
                          />
                        </label>
                        <button
                          x-show="locationForm.id"
                          type="button"
                          class="btn btn-xs btn-outline btn-primary"
                          x-bind:disabled="locationMapLoading"
                          x-on:click="generateLocationMap"
                        >
                          <span x-show="locationMapLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                          <span>🗺 Karte</span>
                        </button>
                      </div>
                    </div>
                    <div
                      x-show="locationForm.imageFile || locationForm.mapFile"
                      class="grid grid-cols-1 md:grid-cols-2 gap-3"
                      style="display: none;"
                    >
                      <div
                        x-show="locationForm.imageFile"
                        class="rounded-xl overflow-hidden border border-base-content/15 bg-base-300/40"
                        style="display: none;"
                      >
                        <div class="px-2.5 py-1 text-[11px] font-semibold opacity-70 border-b border-base-content/10">
                          🖼 Ortsbild
                        </div>
                        <img
                          x-bind:src="locationForm.imageFile ? './api/assets/' + locationForm.imageFile : ''"
                          class="w-full h-auto object-cover"
                        />
                      </div>
                      <div
                        x-show="locationForm.mapFile"
                        class="rounded-xl overflow-hidden border border-base-content/15 bg-base-300/40"
                        style="display: none;"
                      >
                        <div class="px-2.5 py-1 text-[11px] font-semibold opacity-70 border-b border-base-content/10">
                          🗺 Landkarte / Grundriss
                        </div>
                        <img
                          x-bind:src="locationForm.mapFile ? './api/assets/' + locationForm.mapFile : ''"
                          class="w-full h-auto object-cover cursor-pointer"
                          x-on:click="openImageLightbox('locations', locationForm.id, locationForm.mapFile, 'map')"
                          title="Großansicht öffnen"
                        />
                      </div>
                    </div>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Ortsname</span>
                      <input
                        type="text"
                        placeholder="z. B. Wohnung, Stadt, Taverne"
                        class="input input-sm input-bordered w-full"
                        x-model="locationForm.name"
                        required
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Übergeordneter Ort (Ortsbaum, optional)</span>
                      <select class="select select-sm select-bordered w-full" x-model="locationForm.parentId">
                        <option value="">(Kein übergeordneter Ort / Wurzel)</option>
                        <template x-for="l in locations" x-bind:key="l.id">
                          <option
                            x-bind:value="l.id"
                            x-bind:disabled="l.id === locationForm.id"
                            x-text="l.name"
                          />
                        </template>
                      </select>
                    </label>
                    <div>
                      <span class="label-text text-xs block mb-1.5">Ortsgebundene Charaktere (z. B. Barkeeper, Händler)</span>
                      <div class="flex flex-wrap gap-1.5">
                        <template x-for="c in characters" x-bind:key="c.id">
                          <button
                            type="button"
                            class="btn btn-xs"
                            x-bind:class="isResidentSelected(c.id) ? 'btn-primary' : 'btn-outline'"
                            x-bind:data-id="c.id"
                            x-on:click="toggleLocationResident"
                            x-text="c.name"
                          />
                        </template>
                        <span x-show="characters.length === 0" class="text-xs opacity-60">
                          Noch keine Charaktere angelegt.
                        </span>
                      </div>
                    </div>
                    <div>
                      <span class="label-text text-xs block mb-1.5">🌀 Portale / Verbundene Orte (z. B. Weltenübergang)</span>
                      <div class="flex flex-wrap gap-1.5">
                        <template x-for="l in locationTree" x-bind:key="l.id">
                          <button
                            x-show="l.id !== locationForm.id"
                            type="button"
                            class="btn btn-xs"
                            x-bind:class="isLocationPortalSelected(l.id) ? 'btn-secondary' : 'btn-outline'"
                            x-bind:data-id="l.id"
                            x-on:click="toggleLocationPortal"
                            x-text="(l.depth > 0 ? '↳ ' : '📍 ') + l.name"
                          />
                        </template>
                      </div>
                    </div>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Beschreibung des Ortes</span>
                      <textarea
                        rows={3}
                        placeholder="Wie sieht der Ort aus? Architektur, Einrichtung, Umgebung..."
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="locationForm.description"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Atmosphäre / Licht / Geräusche</span>
                      <input
                        type="text"
                        placeholder="z. B. warmes Lampenlicht, entferntes Straßenrauschen"
                        class="input input-sm input-bordered w-full"
                        x-model="locationForm.atmosphere"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Wichtige Details / Requisiten</span>
                      <textarea
                        rows={2}
                        placeholder="z. B. Esstisch, offener Balkon, knarrende Dielen"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="locationForm.details"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Initialer Start-Text im Dialog (optional, Makros erlaubt)</span>
                      <textarea
                        rows={2}
                        placeholder="Wird beim Szenenstart direkt als erster Text im Chat angezeigt..."
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="locationForm.openingMessage"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Standard-Startzustand für neue Szenen (optional)</span>
                      <textarea
                        rows={2}
                        placeholder="z. B. Später Abend, draußen nieselt es leicht."
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="locationForm.defaultSceneState"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Ortsbild-Prompt (optional)</span>
                      <textarea
                        rows={2}
                        placeholder="Wird sonst automatisch aus Beschreibung & Atmosphäre erzeugt..."
                        class="textarea textarea-sm textarea-bordered font-mono text-xs w-full"
                        x-model="locationForm.imagePrompt"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Karten-Beschreibung / Räumliches Layout (optional)</span>
                      <textarea
                        rows={2}
                        placeholder="z. B. Im Norden die Berge, im Zentrum der Marktplatz, östlich die Taverne... (wird sonst aus Beschreibung + Unter-Orten erzeugt)"
                        class="textarea textarea-sm textarea-bordered font-mono text-xs w-full"
                        x-model="locationForm.mapPrompt"
                      />
                    </label>
                    <div
                      x-show="locationForm.gallery && locationForm.gallery.length > 0"
                      class="flex flex-col gap-1.5 pt-2 border-t border-base-content/10"
                      style="display: none;"
                    >
                      <span class="label-text text-xs opacity-70">Orts- &amp; Karten-Archiv (Klick für Großansicht &amp; Auswahl)</span>
                      <div class="flex flex-wrap gap-2">
                        <template x-for="g in (locationForm.gallery || [])" x-bind:key="g.fileName">
                          <div class="relative group w-[75px] h-[75px]">
                            <button
                              type="button"
                              class="w-[75px] h-[75px] rounded-lg overflow-hidden border transition-all block"
                              x-bind:class="(locationForm.imageFile === g.fileName || locationForm.mapFile === g.fileName) ? 'border-primary ring-2 ring-primary/40' : 'border-base-content/15 hover:border-primary/60'"
                              x-on:click="openImageLightbox('locations', locationForm.id, g.fileName, g.kind || 'image', g.label)"
                              x-bind:title="(g.kind === 'map' ? '🗺 Karte: ' : '🖼 Bild: ') + (g.label || g.fileName)"
                            >
                              <img
                                x-bind:src="'./api/assets/' + g.fileName"
                                class="w-[75px] h-[75px] object-cover"
                              />
                              <span
                                class="absolute bottom-0.5 left-0.5 badge badge-xs bg-base-100/85 text-[10px]"
                                x-text="g.kind === 'map' ? '🗺' : '🖼'"
                              />
                            </button>
                            <button
                              type="button"
                              class="btn btn-circle btn-xs btn-error absolute -top-1.5 -right-1.5 opacity-0 group-hover:opacity-100 transition-opacity shadow scale-75"
                              title="Aus Archiv löschen"
                              x-on:click="deleteEntityImage('locations', locationForm.id, g.fileName)"
                            >
                              ✕
                            </button>
                          </div>
                        </template>
                      </div>
                    </div>
                    <div class="flex justify-end gap-2 pt-2">
                      <button x-show="locationForm.id" type="button" class="btn btn-xs btn-error btn-outline mr-auto" x-on:click="deleteLocationForm">
                        Löschen
                      </button>
                      <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeEditor">Abbrechen</button>
                      <button type="submit" class="btn btn-xs btn-primary">Speichern</button>
                    </div>
                  </form>
                </template>

                {/* GameMaster Editor */}
                <template x-if="editorType === 'gamemaster'">
                  <form x-on:submit="saveGmForm" class="flex flex-col gap-3">
                    <div class="flex flex-wrap justify-between items-center gap-2">
                      <h2 class="font-bold text-lg">Spielleiter</h2>
                      <button
                        x-show="gmForm.id"
                        type="button"
                        class="btn btn-xs btn-ghost font-mono opacity-70 hover:opacity-100"
                        x-bind:title="'ID kopieren: ' + gmForm.id"
                        x-on:click="copyEntityId(gmForm.id)"
                        style="display: none;"
                      >
                        <span x-text="copiedId === gmForm.id ? '✓ Kopiert' : '📋 ID'" />
                      </button>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Name</span>
                        <input
                          type="text"
                          placeholder="z. B. Der Chronist"
                          class="input input-sm input-bordered w-full"
                          x-model="gmForm.name"
                          required
                        />
                      </label>
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Erzählstil</span>
                        <input
                          type="text"
                          placeholder="z. B. neutral, noir, spannend"
                          class="input input-sm input-bordered w-full"
                          x-model="gmForm.style"
                        />
                      </label>
                    </div>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Erzähler-Frequenz</span>
                      <select class="select select-sm select-bordered w-full" x-model="gmForm.narrationFrequency">
                        <option value="immer">Immer (jede Runde)</option>
                        <option value="dann_und_wann">Dann und wann (Stimme aus dem Off)</option>
                        <option value="nur_bei_aenderungen">Nur bei Ereignissen / Änderungen</option>
                      </select>
                    </label>
                    <VoiceConfigFields form="gmForm" />
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Regie-Anweisung / System-Prompt</span>
                      <textarea
                        rows={4}
                        placeholder="Wie soll der Spielleiter die Welt und das Tempo führen?"
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="gmForm.systemPrompt"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Eigenes Modell (optional)</span>
                      <ModelSelect
                        groupsExpr="textModelGroups"
                        xModel="gmForm.modelId"
                        emptyLabel="(Szenen-Standardmodell verwenden)"
                      />
                    </label>
                    <label class="label cursor-pointer justify-start gap-2.5 py-1">
                      <input type="checkbox" class="checkbox checkbox-sm checkbox-primary" x-model="gmForm.allowExtras" />
                      <span class="label-text text-xs">Spontane Statisten / Nebenfiguren spawnen erlauben</span>
                    </label>
                    <label class="label cursor-pointer justify-start gap-2.5 py-1">
                      <input type="checkbox" class="checkbox checkbox-sm checkbox-primary" x-model="gmForm.allowLocations" />
                      <span class="label-text text-xs">Spontane neue Orte / Schauplätze erstellen erlauben</span>
                    </label>
                    <div class="flex justify-end gap-2 pt-2">
                      <button x-show="gmForm.id" type="button" class="btn btn-xs btn-error btn-outline mr-auto" x-on:click="deleteGmForm">
                        Löschen
                      </button>
                      <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeEditor">Abbrechen</button>
                      <button type="submit" class="btn btn-xs btn-primary">Speichern</button>
                    </div>
                  </form>
                </template>

                {/* Scene Template Editor */}
                <template x-if="editorType === 'scene'">
                  <form x-on:submit="saveSceneForm" class="flex flex-col gap-3">
                    <div class="flex flex-wrap justify-between items-center gap-2">
                      <h2 class="font-bold text-lg">Szene (Vorlage)</h2>
                      <button
                        x-show="sceneForm.id"
                        type="button"
                        class="btn btn-xs btn-ghost font-mono opacity-70 hover:opacity-100"
                        x-bind:title="'ID kopieren: ' + sceneForm.id"
                        x-on:click="copyEntityId(sceneForm.id)"
                        style="display: none;"
                      >
                        <span x-text="copiedId === sceneForm.id ? '✓ Kopiert' : '📋 ID'" />
                      </button>
                    </div>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Szenen-Titel</span>
                      <input
                        type="text"
                        placeholder="z. B. Hafenkrimi im Regen"
                        class="input input-sm input-bordered w-full"
                        x-model="sceneForm.title"
                        required
                      />
                    </label>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Ort / Location</span>
                        <select class="select select-sm select-bordered w-full" x-model="sceneForm.locationId" required>
                          <template x-for="l in locations" x-bind:key="l.id">
                            <option x-bind:value="l.id" x-text="l.name" />
                          </template>
                        </select>
                      </label>
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Meine Persona</span>
                        <select class="select select-sm select-bordered w-full" x-model="sceneForm.personaId">
                          <option value="">(Ohne feste Persona / Du)</option>
                          <template x-for="p in personas" x-bind:key="p.id">
                            <option x-bind:value="p.id" x-text="p.name" />
                          </template>
                        </select>
                      </label>
                    </div>
                    <div>
                      <span class="label-text text-xs block mb-1.5">Begleiter / Charaktere</span>
                      <div class="flex flex-wrap gap-1.5">
                        <template x-for="c in characters" x-bind:key="c.id">
                          <button
                            type="button"
                            class="btn btn-xs"
                            x-bind:class="isSceneCharSelected(c.id) ? 'btn-primary' : 'btn-outline'"
                            x-bind:data-id="c.id"
                            x-on:click="toggleSceneChar"
                            x-text="c.name"
                          />
                        </template>
                      </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Spielleiter</span>
                        <select class="select select-sm select-bordered w-full" x-model="sceneForm.gameMasterId">
                          <template x-for="g in gameMasters" x-bind:key="g.id">
                            <option x-bind:value="g.id" x-text="g.name" />
                          </template>
                        </select>
                      </label>
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Spontane Nebenfiguren</span>
                        <select class="select select-sm select-bordered w-full" x-model="sceneForm.allowExtrasMode">
                          <option value="">Wie Spielleiter</option>
                          <option value="true">Ja</option>
                          <option value="false">Nein</option>
                        </select>
                      </label>
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Spontane Orte</span>
                        <select class="select select-sm select-bordered w-full" x-model="sceneForm.allowLocationsMode">
                          <option value="">Wie Spielleiter</option>
                          <option value="true">Ja</option>
                          <option value="false">Nein</option>
                        </select>
                      </label>
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Text-Modell</span>
                        <ModelSelect
                          groupsExpr="textModelGroups"
                          xModel="sceneForm.modelId"
                          emptyLabel="(Standard)"
                        />
                      </label>
                      <label class="flex flex-col gap-1 w-full">
                        <span class="label-text text-xs mb-1">Bild-Modell</span>
                        <ModelSelect
                          groupsExpr="imageModelGroups"
                          xModel="sceneForm.imageModelId"
                          emptyLabel="(Standard)"
                        />
                      </label>
                    </div>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Start-Spielzeit / Datum (optional)</span>
                      <input
                        type="text"
                        placeholder="z. B. Tag 214, 08:15 (Morgen)"
                        class="input input-sm input-bordered w-full"
                        x-model="sceneForm.storyTime"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Start-Szenenzustand (optional)</span>
                      <textarea
                        rows={2}
                        placeholder="z. B. Später Abend, draußen regnet es..."
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="sceneForm.sceneState"
                      />
                    </label>
                    <div class="flex flex-col gap-1.5 w-full">
                      <span class="label-text text-xs">Start-Inventar / Tascheninhalt (optional)</span>
                      <div class="flex flex-wrap items-center gap-1.5" x-show="(sceneForm.inventory || []).length > 0" style="display: none;">
                        <template x-for="invItem in (sceneForm.inventory || [])" x-bind:key="invItem">
                          <span class="badge badge-sm badge-secondary badge-outline gap-1">
                            <span x-text="invItem" />
                            <button
                              type="button"
                              class="hover:opacity-70 cursor-pointer font-bold"
                              title="Gegenstand entfernen"
                              x-on:click="removeSceneInventory(invItem)"
                            >
                              ×
                            </button>
                          </span>
                        </template>
                      </div>
                      <div class="flex gap-2">
                        <input
                          type="text"
                          placeholder="Gegenstand (z. B. Fackel, Dietrich, Brief)..."
                          class="input input-sm input-bordered flex-1"
                          x-model="sceneInventoryInput"
                          x-on:keydown="handleSceneInventoryKeydown"
                        />
                        <button type="button" class="btn btn-sm btn-outline" x-on:click="addSceneInventoryFromInput">+</button>
                      </div>
                    </div>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Eröffnungsdialog / Start-Szene (optional, Makros erlaubt)</span>
                      <textarea
                        rows={2}
                        placeholder="Optionaler Einstieg für neue Chats aus dieser Szene..."
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="sceneForm.openingMessage"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="label-text text-xs mb-1">Spielleiter-Notizen (optional)</span>
                      <textarea
                        rows={2}
                        placeholder="Geheime Plot-Fäden oder Hinweise..."
                        class="textarea textarea-sm textarea-bordered w-full"
                        x-model="sceneForm.gmNotes"
                      />
                    </label>
                    <div class="flex flex-wrap justify-end gap-2 pt-2">
                      <button x-show="sceneForm.id" type="button" class="btn btn-xs btn-error btn-outline mr-auto" x-on:click="deleteSceneForm">
                        Löschen
                      </button>
                      <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeEditor">Abbrechen</button>
                      <button type="submit" class="btn btn-xs btn-outline btn-primary">💾 Speichern</button>
                      <button
                        type="button"
                        class="btn btn-xs btn-primary"
                        x-bind:disabled="creatingSession"
                        x-on:click="startChatFromSceneForm"
                      >
                        + Chat starten
                      </button>
                    </div>
                  </form>
                </template>
              </div>
            </div>
          </section>

          {/* VIEW B: NEW SESSION SETUP */}
          <section x-show="viewMode === 'new-session'" class="flex-1 overflow-y-auto p-4 md:p-6" style="display: none;">
            <form x-on:submit="createSession" class="max-w-2xl mx-auto card bg-base-200 border border-base-content/10">
              <div class="card-body gap-4">
                <h2 class="card-title text-lg">Neue Szene zusammenklicken</h2>

                <label class="flex flex-col gap-1 w-full">
                  <span class="label-text text-xs mb-1">Szenen-Titel</span>
                  <input
                    type="text"
                    class="input input-sm input-bordered w-full"
                    placeholder="z. B. Abend in der Wohnung"
                    x-model="newSessionForm.title"
                    required
                  />
                </label>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label class="flex flex-col gap-1 w-full">
                    <span class="label-text text-xs mb-1">Ort / Location</span>
                    <select class="select select-sm select-bordered w-full" x-model="newSessionForm.locationId" required>
                      <template x-for="l in locations" x-bind:key="l.id">
                        <option x-bind:value="l.id" x-text="l.name" />
                      </template>
                    </select>
                  </label>

                  <label class="flex flex-col gap-1 w-full">
                    <span class="label-text text-xs mb-1">Meine Persona</span>
                    <select class="select select-sm select-bordered w-full" x-model="newSessionForm.personaId">
                      <option value="">(Ohne feste Persona / Du)</option>
                      <template x-for="p in personas" x-bind:key="p.id">
                        <option x-bind:value="p.id" x-text="p.name" />
                      </template>
                    </select>
                  </label>
                </div>

                <div>
                  <span class="label-text text-xs block mb-1">Reisegruppe (Begleiter, die von Ort zu Ort mitkommen)</span>
                  <p class="text-[11px] opacity-60 mb-2">
                    Ortsgebundene Charaktere (z. B. Barkeeper) stoßen je nach besuchter Location automatisch dazu.
                  </p>
                  <div class="flex flex-wrap gap-2">
                    <template x-for="c in characters" x-bind:key="c.id">
                      <button
                        type="button"
                        class="btn btn-xs"
                        x-bind:class="isCharSelectedForNew(c.id) ? 'btn-primary' : 'btn-outline'"
                        x-bind:data-id="c.id"
                        x-on:click="toggleNewSessionChar"
                        x-text="c.name"
                      />
                    </template>
                    <span x-show="characters.length === 0" class="text-xs opacity-60">
                      Lege links unter „Charaktere“ zuerst Charaktere an.
                    </span>
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label class="flex flex-col gap-1 w-full">
                    <span class="label-text text-xs mb-1">Spielleiter</span>
                    <select class="select select-sm select-bordered w-full" x-model="newSessionForm.gameMasterId">
                      <template x-for="g in gameMasters" x-bind:key="g.id">
                        <option x-bind:value="g.id" x-text="g.name" />
                      </template>
                    </select>
                  </label>

                  <label class="flex flex-col gap-1 w-full">
                    <span class="label-text text-xs mb-1">Spontane Nebenfiguren</span>
                    <select class="select select-sm select-bordered w-full" x-model="newSessionForm.allowExtrasMode">
                      <option value="">Wie Spielleiter</option>
                      <option value="true">Ja</option>
                      <option value="false">Nein</option>
                    </select>
                  </label>
                  <label class="flex flex-col gap-1 w-full">
                    <span class="label-text text-xs mb-1">Spontane Orte</span>
                    <select class="select select-sm select-bordered w-full" x-model="newSessionForm.allowLocationsMode">
                      <option value="">Wie Spielleiter</option>
                      <option value="true">Ja</option>
                      <option value="false">Nein</option>
                    </select>
                  </label>

                  <label class="flex flex-col gap-1 w-full">
                    <span class="label-text text-xs mb-1">Text-Modell</span>
                    <ModelSelect
                      groupsExpr="textModelGroups"
                      xModel="newSessionForm.modelId"
                    />
                  </label>

                  <label class="flex flex-col gap-1 w-full">
                    <span class="label-text text-xs mb-1">Bild-Modell</span>
                    <ModelSelect
                      groupsExpr="imageModelGroups"
                      xModel="newSessionForm.imageModelId"
                    />
                  </label>
                </div>

                <label class="flex flex-col gap-1 w-full">
                  <span class="label-text text-xs mb-1">Start-Spielzeit / Datum (optional)</span>
                  <input
                    type="text"
                    class="input input-sm input-bordered w-full"
                    placeholder="z. B. Tag 1, 08:00 (Morgen)"
                    x-model="newSessionForm.storyTime"
                  />
                </label>

                <label class="flex flex-col gap-1 w-full">
                  <span class="label-text text-xs mb-1">Eröffnungsdialog / Start-Szene (optional, Makros erlaubt)</span>
                  <textarea
                    rows={2}
                    class="textarea textarea-sm textarea-bordered w-full"
                    placeholder="Optionaler eigener Einstieg, auf dem Spielleiter &amp; Charaktere direkt aufbauen..."
                    x-model="newSessionForm.openingMessage"
                  />
                </label>

                <div class="card-actions justify-end gap-2 pt-2">
                  <button type="button" class="btn btn-ghost btn-sm mr-auto" x-on:click="goHome">
                    Abbrechen
                  </button>
                  <button type="button" class="btn btn-outline btn-sm" x-on:click="saveNewSessionAsScene">
                    💾 Als Szene speichern
                  </button>
                  <button type="submit" class="btn btn-primary btn-sm" x-bind:disabled="creatingSession">
                    <span x-show="creatingSession" class="loading loading-spinner loading-xs" style="display: none;" />
                    <span>Chat starten</span>
                  </button>
                </div>
              </div>
            </form>
          </section>

          {/* VIEW C: ACTIVE GROUP CHAT */}
          <section
            x-show="viewMode === 'chat'"
            class="relative flex-1 min-h-0 flex flex-col overflow-hidden"
            style="display: none;"
          >
            {/* Optional Scene State, Cast/Location Bar, Inventory, GM Notes & Compressed Summary Drawer */}
            <div
              x-show="showNotesPanel"
              class="flex-1 min-h-0 sm:flex-none sm:shrink-0 flex flex-col bg-base-200 border-b border-base-content/10 sm:max-h-[65vh] overflow-hidden"
              style="display: none;"
            >
              {/* Panel Header */}
              <div class="shrink-0 px-4 py-2.5 border-b border-base-content/10 bg-base-200/95 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="font-bold text-sm truncate">⚙️ Szenen-Zustand</span>
                  <span
                    x-show="activeSession && copiedId === activeSession.id"
                    class="badge badge-xs badge-success font-mono"
                    style="display: none;"
                  >
                    ID kopiert
                  </span>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <a
                    x-show="latestAudioExport && activeSession"
                    x-bind:href="getLatestAudioExportUrl()"
                    x-bind:download="latestAudioExport ? latestAudioExport.fileName : ''"
                    class="btn btn-xs btn-success btn-outline"
                    title="Letzte fertige MP3 direkt herunterladen"
                    style="display: none;"
                  >
                    ⬇ MP3
                  </a>
                  <button type="button" class="btn btn-xs btn-primary" x-on:click="saveSceneState">
                    Speichern
                  </button>
                  <div class="dropdown dropdown-end">
                    <button
                      type="button"
                      tabindex={0}
                      class="btn btn-xs btn-ghost btn-square text-base"
                      aria-label="Session-Aktionen"
                      title="Weitere Session-Aktionen"
                    >
                      ⋮
                    </button>
                    <ul
                      tabindex={0}
                      class="dropdown-content menu bg-base-100 border border-base-content/15 rounded-box z-50 w-56 p-2 shadow-xl gap-0.5 text-xs"
                    >
                      <li>
                        <button type="button" x-on:click="saveActiveSessionAsScene">
                          <span>💾 Als Szene speichern</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" x-on:click="exportSessionToNotemate">
                          <span>📓 Nach NoteMate exportieren</span>
                        </button>
                      </li>
                      <li>
                        <button
                          type="button"
                          x-bind:disabled="exportAudioLoading"
                          x-on:click="exportSessionAudio"
                        >
                          <span x-show="exportAudioLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                          <span>🎧 Hörspiel-MP3 rendern</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" x-on:click="openCloneModal">
                          <span>📋 Chat klonen</span>
                        </button>
                      </li>
                      <li x-show="activeSession && activeSession.id" style="display: none;">
                        <button type="button" x-on:click="copyEntityId(activeSession ? activeSession.id : '')">
                          <span>🆔 Session-ID kopieren</span>
                        </button>
                      </li>
                      <li class="menu-title px-2 py-0.5">
                        <span class="border-t border-base-content/10 block w-full" />
                      </li>
                      <li>
                        <button type="button" class="text-error" x-on:click="deleteActiveSession">
                          <span>🗑 Chat löschen</span>
                        </button>
                      </li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    class="btn btn-xs btn-ghost btn-square"
                    x-on:click="toggleNotesPanel"
                    title="Zustand &amp; Parameter schließen"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Scrollable Panel Body */}
              <div class="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
                <div
                  x-show="exportAudioLoading"
                  class="p-2.5 rounded-xl bg-base-100 border border-primary/25 flex flex-col gap-1.5 text-xs"
                  style="display: none;"
                >
                  <div class="flex justify-between items-center gap-2">
                    <span class="font-medium" x-text="exportAudioLabel" />
                    <span class="font-mono opacity-75" x-text="exportAudioPercent + '%'" />
                  </div>
                  <progress class="progress progress-primary w-full h-2" x-bind:value="exportAudioPercent" max="100" />
                </div>

                {/* Card 1: Ort, Karte/Bild & anwesende Charaktere */}
                <div class="p-3 rounded-xl bg-base-100 border border-base-content/10 flex flex-wrap items-center gap-2 text-xs">
                  <select
                    class="select select-sm sm:select-xs select-bordered bg-base-100 font-semibold shrink-0"
                    x-bind:value="activeSession ? activeSession.locationId : ''"
                    x-on:change="changeSessionLocation"
                    title="Aktuellen Ort wechseln"
                  >
                    <template x-for="l in sessionLocationTree" x-bind:key="l.id">
                      <option x-bind:value="l.id" x-text="(l.depth > 0 ? '↳ ' : '📍 ') + l.name" />
                    </template>
                  </select>
                  <button
                    x-show="activeLocation && activeLocation.mapFile"
                    type="button"
                    class="btn btn-sm sm:btn-xs btn-ghost px-2 sm:px-1.5 shrink-0"
                    x-on:click="openLocationMediaModal('map')"
                    title="Ortskarte / Grundriss anzeigen"
                    style="display: none;"
                  >
                    🗺
                  </button>
                  <button
                    x-show="activeLocation && activeLocation.imageFile"
                    type="button"
                    class="btn btn-sm sm:btn-xs btn-ghost px-2 sm:px-1.5 shrink-0"
                    x-on:click="openLocationMediaModal('image')"
                    title="Ortsbild anzeigen"
                    style="display: none;"
                  >
                    🖼
                  </button>
                  <span class="opacity-60 shrink-0">Gruppe:</span>
                  <template x-for="c in activeCast" x-bind:key="c.id">
                    <button
                      type="button"
                      class="badge badge-md sm:badge-sm badge-outline hover:badge-primary cursor-pointer gap-1.5 py-3 sm:py-2.5 shrink-0"
                      x-bind:data-id="c.id"
                      x-on:click="nudgeCharacter"
                      title="Begleiter – klicken zum Antworten"
                    >
                      <img
                        x-show="c.portraitFile"
                        x-bind:src="c.portraitFile ? ('./api/assets/' + c.portraitFile) : ''"
                        class="w-4 h-4 rounded object-cover"
                        style="display: none;"
                      />
                      <span x-text="c.name" />
                    </button>
                  </template>
                  <template x-if="activeResidents.length > 0">
                    <span class="opacity-60 ml-1 shrink-0">Vor Ort:</span>
                  </template>
                  <template x-for="r in activeResidents" x-bind:key="r.id">
                    <button
                      type="button"
                      class="badge badge-md sm:badge-sm badge-secondary badge-outline hover:badge-secondary cursor-pointer gap-1.5 py-3 sm:py-2.5 shrink-0"
                      x-bind:data-id="r.id"
                      x-on:click="nudgeCharacter"
                      title="Charakter vor Ort – klicken zum Antworten"
                    >
                      <img
                        x-show="r.portraitFile"
                        x-bind:src="r.portraitFile ? ('./api/assets/' + r.portraitFile) : ''"
                        class="w-4 h-4 rounded object-cover"
                        style="display: none;"
                      />
                      <span x-text="'📍 ' + r.name" />
                    </button>
                  </template>
                </div>

                {/* Card 2: Einstellungen & Szenenzustand */}
                <div class="p-3 rounded-xl bg-base-100 border border-base-content/10 space-y-2.5">
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label class="flex flex-col gap-1 w-full">
                      <span class="text-xs sm:text-[11px] font-semibold opacity-70">Chat-Name</span>
                      <input
                        type="text"
                        class="input input-sm sm:input-xs input-bordered w-full text-base sm:text-xs"
                        placeholder="Name dieses Chats..."
                        x-model="sessionTitleDraft"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="text-xs sm:text-[11px] font-semibold opacity-70">Spielleiter</span>
                      <select class="select select-sm sm:select-xs select-bordered w-full text-sm sm:text-xs" x-model="sessionGameMasterIdDraft">
                        <template x-for="g in gameMasters" x-bind:key="g.id">
                          <option x-bind:value="g.id" x-text="g.name" />
                        </template>
                      </select>
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="text-xs sm:text-[11px] font-semibold opacity-70">Spontane Nebenfiguren</span>
                      <select class="select select-sm sm:select-xs select-bordered w-full text-sm sm:text-xs" x-model="sessionAllowExtrasDraft">
                        <option value="">Wie Spielleiter</option>
                        <option value="true">Ja</option>
                        <option value="false">Nein</option>
                      </select>
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="text-xs sm:text-[11px] font-semibold opacity-70">Spontane Orte</span>
                      <select class="select select-sm sm:select-xs select-bordered w-full text-sm sm:text-xs" x-model="sessionAllowLocationsDraft">
                        <option value="">Wie Spielleiter</option>
                        <option value="true">Ja</option>
                        <option value="false">Nein</option>
                      </select>
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="text-xs sm:text-[11px] font-semibold opacity-70">Text-Modell</span>
                      <ModelSelect
                        groupsExpr="textModelGroups"
                        xModel="sessionModelIdDraft"
                        emptyLabel="(Standard)"
                        class="select select-sm sm:select-xs select-bordered font-mono w-full text-sm sm:text-xs"
                      />
                    </label>
                    <label class="flex flex-col gap-1 w-full">
                      <span class="text-xs sm:text-[11px] font-semibold opacity-70">Bild-Modell</span>
                      <ModelSelect
                        groupsExpr="imageModelGroups"
                        xModel="sessionImageModelIdDraft"
                        emptyLabel="(Standard)"
                        class="select select-sm sm:select-xs select-bordered font-mono w-full text-sm sm:text-xs"
                      />
                    </label>
                  </div>
                  <div
                    x-show="getActiveSessionVariableList().length > 0"
                    class="flex flex-wrap items-center gap-1.5 text-xs sm:text-[11px]"
                    style="display: none;"
                  >
                    <span class="font-semibold opacity-70">Variablen:</span>
                    <template x-for="item in getActiveSessionVariableList()" x-bind:key="item.key">
                      <span class="badge badge-sm sm:badge-xs badge-outline font-mono" x-text="'{{$' + item.key + '}} = ' + item.value" />
                    </template>
                  </div>
                  <label class="flex flex-col gap-1 w-full">
                    <span class="text-xs sm:text-[11px] font-semibold opacity-70">Aktuelle Spielzeit / Datum (optional)</span>
                    <input
                      type="text"
                      placeholder="z. B. Tag 214, 08:15 (Morgen)"
                      class="input input-sm sm:input-xs input-bordered w-full text-base sm:text-xs"
                      x-model="storyTimeDraft"
                    />
                  </label>
                  <label class="flex flex-col gap-1 w-full">
                    <span class="text-xs sm:text-[11px] font-semibold opacity-70">Aktueller Szenenzustand (Spielleiter-Notiz)</span>
                    <textarea
                      rows={3}
                      class="textarea textarea-sm sm:textarea-xs textarea-bordered w-full text-base sm:text-xs"
                      x-model="sceneStateDraft"
                    />
                  </label>
                </div>

                {/* Card 3: Tasche & Geheimer SL-Merkzettel */}
                <div class="p-3 rounded-xl bg-base-100 border border-base-content/10 space-y-3">
                  <div class="flex flex-col gap-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs sm:text-[11px] font-semibold">🎒 Tasche / Gepäck</span>
                      <span class="text-[11px] sm:text-[10px] opacity-60">Wird vom Spielleiter &amp; dir gepflegt</span>
                    </div>
                    <div class="flex flex-wrap gap-1.5" x-show="activeSession && (activeSession.inventory || []).length > 0" style="display: none;">
                      <template x-for="item in (activeSession ? (activeSession.inventory || []) : [])" x-bind:key="item">
                        <span class="badge badge-md sm:badge-sm badge-outline gap-1.5 py-2.5 sm:py-2">
                          <span x-text="item" />
                          <button
                            type="button"
                            class="hover:text-error cursor-pointer font-bold"
                            title="Aus Tasche entfernen"
                            x-bind:data-item="item"
                            x-on:click="removeInventoryItem"
                          >
                            ×
                          </button>
                        </span>
                      </template>
                    </div>
                    <div x-show="!activeSession || !(activeSession.inventory || []).length" class="text-xs sm:text-[11px] opacity-50">
                      Tasche ist leer.
                    </div>
                    <form class="flex gap-2" x-on:submit="addInventoryItem">
                      <input
                        type="text"
                        class="input input-sm sm:input-xs input-bordered flex-1 text-base sm:text-xs"
                        placeholder="Gegenstand hinzufügen (z. B. Messingschlüssel)..."
                        x-model="newInventoryItem"
                      />
                      <button type="submit" class="btn btn-sm sm:btn-xs btn-outline">+</button>
                    </form>
                  </div>

                  <div class="flex flex-col gap-1.5 pt-2.5 border-t border-base-content/10">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs sm:text-[11px] font-semibold">🗝️ Spielleiter-Merkzettel (nur SL)</span>
                      <span class="text-[11px] sm:text-[10px] opacity-60">Charaktere sehen diese Notizen nicht</span>
                    </div>
                    <textarea
                      rows={2}
                      class="textarea textarea-sm sm:textarea-xs textarea-bordered w-full text-base sm:text-xs"
                      placeholder="Offene Plot-Fäden, versteckte Hinweise oder Pläne für später..."
                      x-model="gmNotesDraft"
                    />
                  </div>

                  <div x-show="compressedSummaryDraft" class="flex flex-col gap-1.5 pt-2.5 border-t border-base-content/10" style="display: none;">
                    <span class="text-xs sm:text-[11px] font-semibold opacity-70">Komprimierte Vorgeschichte (automatisch verdichtet)</span>
                    <textarea
                      rows={2}
                      class="textarea textarea-sm sm:textarea-xs textarea-bordered w-full opacity-80 text-base sm:text-xs"
                      x-model="compressedSummaryDraft"
                    />
                  </div>
                </div>

                {/* Prompt-Vorschau */}
                <details
                  class="px-3 py-2 rounded-xl bg-base-100 border border-base-content/10"
                  x-on:toggle="if ($el.open) { loadSessionPromptPreview(); $nextTick(() => $el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })); }"
                >
                  <summary class="text-xs sm:text-[11px] font-semibold opacity-80 cursor-pointer select-none hover:opacity-100 py-0.5">
                    🔍 Initialer Prompt, aufgelöste Makros &amp; Parameter anzeigen
                  </summary>
                  <div class="mt-2 flex flex-col gap-2 text-xs sm:text-[11px]">
                    <div class="flex flex-wrap gap-2 opacity-80">
                      <span>
                        <strong>Persona:</strong> <span x-text="activePersonaName" />
                      </span>
                      <span>·</span>
                      <span>
                        <strong>Spielleiter:</strong> <span x-text="activeGameMasterName" />
                      </span>
                      <span>·</span>
                      <span>
                        <strong>Ort:</strong> <span x-text="activeLocationName" />
                      </span>
                    </div>
                    <pre
                      class="whitespace-pre-wrap break-words font-mono text-xs sm:text-[11px] bg-base-300/60 border border-base-content/10 rounded-lg p-3 min-h-24 max-h-96 overflow-y-auto leading-relaxed text-base-content"
                      x-text="sessionPromptLoading ? 'Lade Prompt-Vorschau...' : (sessionPromptPreview || (activeSession ? activeSession.resolvedContext : '') || '(Kein Kontext vorhanden)')"
                    />
                  </div>
                </details>
              </div>
            </div>

            {/* Messages */}
            <div
              id="skald-thread"
              x-bind:class="showNotesPanel ? 'hidden sm:block' : ''"
              class="flex-1 min-h-0 overflow-y-auto px-2.5 py-3 sm:p-4 md:p-6 space-y-4 sm:space-y-5 max-w-4xl w-full mx-auto"
              x-on:scroll="onThreadScroll"
              x-on:touchstart="onThreadTouchStart"
              x-on:touchmove="onThreadTouchMove"
              x-on:touchend="onThreadTouchEnd"
              x-on:touchcancel="onThreadTouchEnd"
            >
              <template x-for="msg in (activeSession ? activeSession.messages : [])" x-bind:key="msg.id">
                <div
                  class="group"
                  x-bind:data-msg-id="msg.id"
                  x-bind:class="messageGroupClass(msg.id)"
                  x-bind:style="freshMessageStyle(msg.id)"
                >
                  {/* User */}
                  <template x-if="msg.kind === 'user'">
                    <div class="chat chat-end">
                      <div x-show="msg.portraitFile" class="chat-image avatar" style="display: none;">
                        <div class="w-7 h-7 sm:w-9 sm:h-9 rounded-xl overflow-hidden">
                          <img x-bind:src="msg.portraitFile ? './api/assets/' + msg.portraitFile : ''" class="object-cover" />
                        </div>
                      </div>
                      <div
                        class="chat-header text-xs opacity-70 mb-1 flex items-center gap-1.5"
                        x-bind:class="openMessageMenuId === msg.id ? 'relative z-30 opacity-100' : ''"
                      >
                        <span x-text="msg.speakerName" />
                        <span
                          class="inline-flex items-center gap-1 transition-opacity"
                          x-bind:class="openMessageMenuId === msg.id || speakingMessageId === msg.id ? 'opacity-100' : 'opacity-75 sm:opacity-35 sm:group-hover:opacity-100 focus-within:opacity-100'"
                        >
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                            x-bind:class="speakingMessageId === msg.id ? 'text-primary opacity-100' : ''"
                            x-bind:title="speakingMessageId === msg.id ? 'Vorlesen stoppen' : 'Nachricht vorlesen'"
                            x-on:click="toggleSpeakMessage(msg)"
                            x-text="speakingMessageId === msg.id ? '⏹' : '🔊'"
                          />
                          <div class="relative inline-block">
                            <button
                              type="button"
                              class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                              title="Nachricht-Aktionen"
                              x-on:click="toggleMessageMenu(msg.id, $event)"
                            >
                              ⋯
                            </button>
                            <ul
                              x-show="openMessageMenuId === msg.id"
                              style="display: none;"
                              class="menu bg-base-200 border border-base-content/15 rounded-box z-50 w-48 p-1.5 shadow-xl text-xs absolute right-0 top-full mt-1"
                            >
                              <li>
                                <button type="button" class="py-2" x-on:click="startEditMessage(msg, $event)">✎ Bearbeiten</button>
                              </li>
                              <li>
                                <button type="button" class="py-2" x-on:click="deleteChatMessage(msg.id, false)">🗑 Löschen</button>
                              </li>
                              <li>
                                <button type="button" class="py-2 text-error" x-on:click="deleteChatMessage(msg.id, true)">
                                  ✂ Ab hier abschneiden
                                </button>
                              </li>
                            </ul>
                          </div>
                        </span>
                      </div>
                      <template x-if="editingMessageId !== msg.id">
                        <div
                          class="chat-bubble chat-bubble-primary max-w-[90%] sm:max-w-[80%]"
                          x-bind:class="chatFontSizeClass"
                          x-html="formatChatText(msg.content)"
                        />
                      </template>
                      <template x-if="editingMessageId === msg.id">
                        <div class="w-full max-w-xl bg-base-200 border border-base-content/15 rounded-xl p-2.5 flex flex-col gap-2">
                          <textarea
                            rows={3}
                            class="textarea textarea-bordered w-full text-base sm:text-sm leading-snug"
                            x-model="editingMessageContent"
                          />
                          <div class="flex justify-end gap-1.5">
                            <button type="button" class="btn btn-xs btn-ghost" x-on:click="cancelEditMessage">Abbrechen</button>
                            <button type="button" class="btn btn-xs btn-primary" x-on:click="saveEditedMessage">Speichern</button>
                          </div>
                        </div>
                      </template>
                    </div>
                  </template>

                  {/* Narrator / Game Master */}
                  <template x-if="msg.kind === 'narrator' && !isSceneStateMessage(msg)">
                    <div
                      class="my-2 px-3 sm:px-4 py-2.5 rounded-xl bg-base-200/80 border border-base-content/10 italic text-base-content/85"
                      x-bind:class="chatFontSizeClass"
                    >
                      <div
                        class="flex items-center justify-between gap-2 mb-1 not-italic"
                        x-bind:class="openMessageMenuId === msg.id ? 'relative z-30' : ''"
                      >
                        <span class="font-semibold text-primary text-xs sm:text-sm" x-text="msg.speakerName + ':'" />
                        <span
                          class="inline-flex items-center gap-1 transition-opacity"
                          x-bind:class="openMessageMenuId === msg.id || speakingMessageId === msg.id ? 'opacity-100' : 'opacity-75 sm:opacity-35 sm:group-hover:opacity-100 focus-within:opacity-100'"
                        >
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                            x-bind:class="speakingMessageId === msg.id ? 'text-primary opacity-100' : ''"
                            x-bind:title="speakingMessageId === msg.id ? 'Vorlesen stoppen' : 'Nachricht vorlesen'"
                            x-on:click="toggleSpeakMessage(msg)"
                            x-text="speakingMessageId === msg.id ? '⏹' : '🔊'"
                          />
                          <div class="relative inline-block">
                            <button
                              type="button"
                              class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                              title="Nachricht-Aktionen"
                              x-on:click="toggleMessageMenu(msg.id, $event)"
                            >
                              ⋯
                            </button>
                            <ul
                              x-show="openMessageMenuId === msg.id"
                              style="display: none;"
                              class="menu bg-base-200 border border-base-content/15 rounded-box z-50 w-48 p-1.5 shadow-xl text-xs absolute right-0 top-full mt-1"
                            >
                              <li>
                                <button type="button" class="py-2" x-on:click="startEditMessage(msg, $event)">✎ Bearbeiten</button>
                              </li>
                              <li>
                                <button type="button" class="py-2" x-on:click="deleteChatMessage(msg.id, false)">🗑 Löschen</button>
                              </li>
                              <li>
                                <button type="button" class="py-2 text-error" x-on:click="deleteChatMessage(msg.id, true)">
                                  ✂ Ab hier abschneiden
                                </button>
                              </li>
                            </ul>
                          </div>
                        </span>
                      </div>
                      <template x-if="editingMessageId !== msg.id">
                        <div x-html="formatChatText(msg.content)" />
                      </template>
                      <template x-if="editingMessageId === msg.id">
                        <div class="not-italic flex flex-col gap-2 mt-1">
                          <textarea
                            rows={3}
                            class="textarea textarea-bordered w-full text-base sm:text-sm leading-snug"
                            x-model="editingMessageContent"
                          />
                          <div class="flex justify-end gap-1.5">
                            <button type="button" class="btn btn-xs btn-ghost" x-on:click="cancelEditMessage">Abbrechen</button>
                            <button type="button" class="btn btn-xs btn-primary" x-on:click="saveEditedMessage">Speichern</button>
                          </div>
                        </div>
                      </template>
                    </div>
                  </template>

                  {/* Scene State (collapsible, excluded from TTS) */}
                  <template x-if="isSceneStateMessage(msg)">
                    <div class="relative my-1.5 rounded-lg bg-base-200/50 border border-base-content/10 text-base-content/75">
                      <div class="absolute right-2 top-1 z-10 inline-flex items-center gap-0.5 opacity-80 sm:opacity-40 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                          title="Bearbeiten"
                          x-on:click="startEditMessage(msg, $event)"
                        >
                          ✎
                        </button>
                        <button
                          type="button"
                          class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                          title="Nur diese Nachricht löschen"
                          x-on:click="deleteChatMessage(msg.id, false)"
                        >
                          🗑
                        </button>
                        <button
                          type="button"
                          class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                          title="Diese und alle folgenden Nachrichten entfernen"
                          x-on:click="deleteChatMessage(msg.id, true)"
                        >
                          ✂
                        </button>
                      </div>
                      <details>
                        <summary class="px-3 py-2 pr-28 cursor-pointer select-none flex items-center gap-2 text-xs hover:text-base-content">
                          <span class="font-medium opacity-80">🎬 Szenenzustand</span>
                        </summary>
                        <div class="px-3 pb-2.5 pt-1.5 border-t border-base-content/10 italic text-base-content/85" x-bind:class="chatFontSizeClass">
                          <template x-if="editingMessageId !== msg.id">
                            <div x-html="formatChatText(msg.content)" />
                          </template>
                          <template x-if="editingMessageId === msg.id">
                            <div class="not-italic flex flex-col gap-2 mt-1">
                              <textarea
                                rows={3}
                                class="textarea textarea-bordered w-full text-base sm:text-sm leading-snug"
                                x-model="editingMessageContent"
                              />
                              <div class="flex justify-end gap-1.5">
                                <button type="button" class="btn btn-xs btn-ghost" x-on:click="cancelEditMessage">Abbrechen</button>
                                <button type="button" class="btn btn-xs btn-primary" x-on:click="saveEditedMessage">Speichern</button>
                              </div>
                            </div>
                          </template>
                        </div>
                      </details>
                    </div>
                  </template>

                  {/* Character */}
                  <template x-if="msg.kind === 'character'">
                    <div class="chat chat-start">
                      <div x-show="msg.portraitFile" class="chat-image avatar" style="display: none;">
                        <div class="w-7 h-7 sm:w-9 sm:h-9 rounded-xl overflow-hidden">
                          <img x-bind:src="msg.portraitFile ? './api/assets/' + msg.portraitFile : ''" class="object-cover" />
                        </div>
                      </div>
                      <div
                        class="chat-header text-xs opacity-70 mb-1 flex items-center gap-1.5"
                        x-bind:class="openMessageMenuId === msg.id ? 'relative z-30 opacity-100' : ''"
                      >
                        <span x-text="msg.speakerName" />
                        <span
                          class="inline-flex items-center gap-1 transition-opacity"
                          x-bind:class="openMessageMenuId === msg.id || speakingMessageId === msg.id ? 'opacity-100' : 'opacity-75 sm:opacity-35 sm:group-hover:opacity-100 focus-within:opacity-100'"
                        >
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                            x-bind:class="speakingMessageId === msg.id ? 'text-primary opacity-100' : ''"
                            x-bind:title="speakingMessageId === msg.id ? 'Vorlesen stoppen' : 'Nachricht vorlesen'"
                            x-on:click="toggleSpeakMessage(msg)"
                            x-text="speakingMessageId === msg.id ? '⏹' : '🔊'"
                          />
                          <div class="relative inline-block">
                            <button
                              type="button"
                              class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                              title="Nachricht-Aktionen"
                              x-on:click="toggleMessageMenu(msg.id, $event)"
                            >
                              ⋯
                            </button>
                            <ul
                              x-show="openMessageMenuId === msg.id"
                              style="display: none;"
                              class="menu bg-base-200 border border-base-content/15 rounded-box z-50 w-48 p-1.5 shadow-xl text-xs absolute left-0 top-full mt-1"
                            >
                              <li>
                                <button type="button" class="py-2" x-on:click="startEditMessage(msg, $event)">✎ Bearbeiten</button>
                              </li>
                              <li>
                                <button type="button" class="py-2" x-on:click="deleteChatMessage(msg.id, false)">🗑 Löschen</button>
                              </li>
                              <li>
                                <button type="button" class="py-2 text-error" x-on:click="deleteChatMessage(msg.id, true)">
                                  ✂ Ab hier abschneiden
                                </button>
                              </li>
                            </ul>
                          </div>
                        </span>
                      </div>
                      <template x-if="editingMessageId !== msg.id">
                        <div
                          class="chat-bubble max-w-[90%] sm:max-w-[80%]"
                          x-bind:class="chatFontSizeClass"
                          x-html="formatChatText(msg.content)"
                        />
                      </template>
                      <template x-if="editingMessageId === msg.id">
                        <div class="w-full max-w-xl bg-base-200 border border-base-content/15 rounded-xl p-2.5 flex flex-col gap-2">
                          <textarea
                            rows={3}
                            class="textarea textarea-bordered w-full text-base sm:text-sm leading-snug"
                            x-model="editingMessageContent"
                          />
                          <div class="flex justify-end gap-1.5">
                            <button type="button" class="btn btn-xs btn-ghost" x-on:click="cancelEditMessage">Abbrechen</button>
                            <button type="button" class="btn btn-xs btn-primary" x-on:click="saveEditedMessage">Speichern</button>
                          </div>
                        </div>
                      </template>
                    </div>
                  </template>

                  {/* Scene Image */}
                  <template x-if="msg.kind === 'image'">
                    <div class="chat chat-start">
                      <div class="chat-header text-xs opacity-70 mb-1 flex items-center gap-2">
                        <span>Szenenbild</span>
                        <span class="inline-flex items-center gap-0.5 opacity-80 sm:opacity-40 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                            title="Bild-Nachricht löschen"
                            x-on:click="deleteChatMessage(msg.id, false)"
                          >
                            🗑
                          </button>
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                            title="Diese und alle folgenden Nachrichten entfernen"
                            x-on:click="deleteChatMessage(msg.id, true)"
                          >
                            ✂
                          </button>
                        </span>
                      </div>
                      <div class="chat-bubble p-3 max-w-lg space-y-2">
                        <img
                          x-bind:src="msg.imageFile ? ('./api/assets/' + msg.imageFile) : ''"
                          class="rounded-lg w-full h-auto object-cover"
                        />
                        <p class="text-[11px] opacity-60 font-mono" x-text="msg.imagePrompt" />
                      </div>
                    </div>
                  </template>
                </div>
              </template>

              <div x-show="turnLoading" class="flex items-center gap-2 text-xs opacity-60 py-2" style="display: none;">
                <span class="loading loading-dots loading-sm" />
                <span>Spielleiter &amp; Charaktere reagieren...</span>
              </div>
            </div>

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
        </main>

        {/* VERTICAL RESIZER (DESKTOP ONLY) */}
        <div
          x-show="showWorkshop"
          x-on:mousedown="startWorkshopResize($event)"
          x-on:dblclick="resetWorkshopWidth"
          x-bind:class="workshopResizing ? 'bg-primary' : 'bg-base-content/10 hover:bg-primary/60'"
          class="hidden md:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center transition-colors select-none z-30"
          title="Ziehen zum Verbreitern (Doppelklick = Standardbreite)"
          style="display: none;"
        >
          <div class="w-0.5 h-8 rounded-full bg-base-content/30 pointer-events-none" />
        </div>

        {/* RIGHT DRAWER: NEUTRALER WERKSTATT-CHAT */}
        <aside
          x-show="showWorkshop"
          x-bind:style="workshopAsideStyle"
          class="fixed inset-0 md:static w-full md:w-[var(--workshop-width,24rem)] md:shrink-0 bg-base-200 border-l border-base-content/10 flex flex-col z-50 md:z-30"
          style="display: none;"
        >
          <div class="px-4 py-3 border-b border-base-content/10 flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <div>
                <h3 class="font-bold text-sm">🧠 Werkstatt-Chat</h3>
                <p class="text-[11px] opacity-60">Neutraler Assistent für Charaktere, Orte &amp; Ideen</p>
              </div>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="btn btn-ghost btn-xs"
                  x-bind:class="showWorkshopPrompt ? 'btn-active' : ''"
                  x-on:click="toggleWorkshopPrompt"
                  title="Eigenen Tonalitäts-/System-Prompt bearbeiten"
                >
                  ⚙ Prompt
                </button>
                <button type="button" class="btn btn-ghost btn-xs" x-on:click="clearWorkshop" title="Chat leeren">🗑</button>
                <button type="button" class="btn btn-ghost btn-xs" x-on:click="toggleWorkshop">✕</button>
              </div>
            </div>
            <ModelSelect
              groupsExpr="textModelGroups"
              xModel="workshopModelId"
              class="select select-xs select-bordered font-mono w-full bg-base-100"
              ariaLabel="Werkstatt-Modell"
            />
            <div x-show="showWorkshopPrompt" class="bg-base-100 border border-base-content/10 rounded-lg p-2 space-y-1.5" style="display: none;">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-semibold opacity-80">Eigener Werkstatt-System-Prompt</span>
                <button type="button" class="btn btn-ghost btn-xs text-[10px]" x-on:click="resetWorkshopPrompt" title="Auf Standard zurücksetzen">
                  ↺ Standard
                </button>
              </div>
              <textarea
                class="textarea textarea-bordered textarea-xs w-full text-xs leading-snug font-mono"
                rows={5}
                x-model="workshopSystemPrompt"
                x-on:input="saveWorkshopPrompt"
                placeholder="Tonalitäts- und Stilvorgaben für die Werkstatt..."
              />
            </div>
          </div>

          <div id="skald-workshop-thread" class="flex-1 overflow-y-auto p-3 space-y-3">
            <div x-show="workshopMessages.length === 0" class="text-xs opacity-60 text-center py-8 px-2">
              Entwirf hier gemeinsam mit der KI neue Charaktere, Charakterzüge, Orte oder Szenen-Ideen – links bleibt alles offen.
            </div>
            <template x-for="(wm, widx) in workshopMessages" x-bind:key="widx">
              <div class="chat" x-bind:class="wm.role === 'user' ? 'chat-end' : 'chat-start'">
                <div class="chat-header text-[11px] opacity-60 mb-0.5" x-text="wm.role === 'user' ? 'Du' : 'Werkstatt'" />
                <div
                  class="chat-bubble text-xs sm:text-sm leading-relaxed"
                  x-bind:class="wm.role === 'user' ? 'chat-bubble-primary' : ''"
                >
                  <img
                    x-show="wm.image"
                    x-bind:src="wm.image"
                    alt="Angehängtes Bild"
                    class="max-h-48 rounded-lg mb-2 border border-base-content/15"
                    style="display: none;"
                  />
                  <div x-html="formatChatText(wm.content)" />
                </div>
                <div
                  x-show="wm.toolsUsed && wm.toolsUsed.length > 0"
                  class="chat-footer flex flex-wrap gap-1 mt-1"
                  style="display: none;"
                >
                  <template x-for="toolName in (wm.toolsUsed || [])" x-bind:key="toolName">
                    <span class="badge badge-xs badge-outline font-mono opacity-75" x-text="toolName" />
                  </template>
                </div>
              </div>
            </template>
            <div x-show="workshopLoading" class="flex items-center gap-2 text-xs opacity-60" style="display: none;">
              <span class="loading loading-dots loading-xs" />
              <span>Schreibt...</span>
            </div>
          </div>

          <div class="p-3 border-t border-base-content/10 flex flex-col gap-2">
            <div
              x-show="workshopAttachedImage"
              class="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-base-100 border border-base-content/10 self-start"
              style="display: none;"
            >
              <img x-bind:src="workshopAttachedImage" alt="Vorschau" class="h-12 w-12 object-cover rounded" />
              <span class="text-xs opacity-75">Bild angehängt</span>
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                x-on:click="clearWorkshopAttachedImage"
                title="Bild entfernen"
              >
                ✕
              </button>
            </div>

            <form x-on:submit="sendWorkshop" class="flex items-end gap-2">
              <label class="btn btn-ghost btn-sm px-2" title="Bild anhängen (oder per Strg+V / Drag & Drop)">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
                <input
                  type="file"
                  class="hidden"
                  accept="image/*"
                  x-on:change="handleWorkshopFileSelect($event)"
                />
              </label>
              <textarea
                id="skald-workshop-input"
                rows={2}
                class="textarea textarea-bordered flex-1 text-base sm:text-sm leading-snug min-h-[3.25rem] max-h-40 resize-none py-2 px-3"
                placeholder="Idee, Charakterzug, Ort oder Bild (Strg+V)..."
                x-model="workshopInput"
                x-on:input="autoResizeWorkshopInput"
                x-on:keydown="handleWorkshopKeydown"
                x-on:paste="handleWorkshopPaste($event)"
                x-on:drop="handleWorkshopDrop($event)"
                x-on:dragover="onWorkshopDragOver($event)"
                x-bind:disabled="workshopLoading"
              />
              <button
                type="submit"
                class="btn btn-primary btn-sm self-end"
                x-bind:disabled="workshopLoading || (!workshopInput.trim() && !workshopAttachedImage)"
              >
                Senden
              </button>
            </form>
          </div>
        </aside>

        {/* HELP MODAL: SPIELANLEITUNG, SCHREIBKONVENTIONEN & MAKROSYNTAX */}
        <div
          x-show="showHelpModal"
          x-on:click="if ($event.target === $event.currentTarget) closeHelpModal()"
          class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          style="display: none;"
        >
          <div class="card bg-base-200 border border-base-content/15 max-w-2xl w-full max-h-[90dvh] overflow-y-auto shadow-2xl">
            <div class="card-body gap-4">
              <div class="flex justify-between items-center border-b border-base-content/10 pb-2">
                <h3 class="font-bold text-base">📖 Skaldmate-Spielanleitung &amp; Makros</h3>
                <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeHelpModal">✕</button>
              </div>

              <div class="space-y-4 text-xs sm:text-sm">
                <div>
                  <h4 class="font-semibold text-primary mb-1.5">1. Weltbau &amp; Rollen (Was gehört wohin?)</h4>
                  <ul class="space-y-1.5 text-base-content/85 list-disc list-inside">
                    <li>
                      <strong>Orte als Baum:</strong> Root-Universum (z. B. <em>Terra</em>, <em>Eternia</em>) → Stadt/Haus → Raum. Übergeordnete{" "}
                      <em>Beschreibung</em> knapp halten (1–2 Sätze); Details in den Zielraum packen.
                    </li>
                    <li>
                      <strong>Orts-NPCs vs. Gruppe:</strong> <em>Ortsgebundene Charaktere</em>{" "}
                      am Ort stoßen automatisch dazu, sobald du dort bist. Die <em>Reisegruppe</em> einer Szene reist von Ort zu Ort mit.
                    </li>
                    <li>
                      <strong>🌀 Portale &amp; Rückreisestein:</strong> Unter <em>Portale / Verbundene Orte</em>{" "}
                      verlinkst du Weltenübergänge. Beim Durchqueren landet automatisch ein einmaliger <strong>Rückreisestein</strong>{" "}
                      im Inventar, der dich zurückbringt und danach verschwindet.
                    </li>
                    <li>
                      <strong>Charaktere:</strong> <em>Clan / Zugehörigkeit</em> geht informativ in den KI-Prompt; <em>Tags</em>{" "}
                      filtern deine Charakter-Sidebar.
                    </li>
                    <li>
                      <strong>Spielleiter vs. Szene vs. Chat:</strong> Spielleiter regeln Stil, Erzählhäufigkeit &amp; Standard für{" "}
                      <em>Spontane Nebenfiguren</em> (pro Szene überschreibbar). Eine <strong>Szene</strong> ist die Vorlage; ein{" "}
                      <strong>Chat</strong> ist der laufende Durchlauf (erhält beim Start einmalig einen Start-Plot &amp; Buch-Untertitel).
                    </li>
                  </ul>
                </div>

                <div>
                  <h4 class="font-semibold text-primary mb-1.5">2. Im laufenden Chat</h4>
                  <ul class="space-y-1 text-base-content/85 list-disc list-inside">
                    <li>
                      <code class="font-mono bg-base-300 px-1 rounded">*Handlung*</code>,{" "}
                      <code class="font-mono bg-base-300 px-1 rounded">&quot;Rede&quot;</code>,{" "}
                      <code class="font-mono bg-base-300 px-1 rounded">(stille Gedanken)</code> (andere Figuren hören sie nicht)
                    </li>
                    <li>
                      <code class="font-mono bg-base-300 px-1 rounded">[Regieanweisung]</code> – OOC-Hinweis direkt an den Spielleiter (z. B.{" "}
                      <span class="font-mono">[Zeitsprung zum Morgen]</span> oder <span class="font-mono">[Es klopft]</span>)
                    </li>
                    <li>
                      <code class="font-mono bg-base-300 px-1 rounded">@Name</code> – spricht gezielt einen Charakter an (oder unter{" "}
                      <strong>⚙️ Zustand</strong> auf den Charakter-Badge tippen = Einzelruf)
                    </li>
                    <li>
                      <strong>⚙️ Zustand</strong> (oben rechts / ⋮ Menü): Ort wechseln, Gruppe/Bewohner ansprechen, Tasche/Inventar,{" "}
                      <em>Spielleiter-Merkzettel</em>, <em>Prompt-Vorschau</em>, <em>Als Szene speichern</em>, <em>Klonen</em> &amp;{" "}
                      <em>Nach NoteMate</em>.
                    </li>
                    <li>
                      <strong>🛠 Einstellungen:</strong> Chat-Schriftgröße anpassen. <strong>🧠 Werkstatt:</strong>{" "}
                      KI-Assistent zum Erstellen &amp; Pflegen von Figuren, Orten, Szenen und laufenden Chats.
                    </li>
                  </ul>
                </div>

                <div>
                  <h4 class="font-semibold text-primary mb-1.5">3. Makrosyntax (in Nachrichten, Orten &amp; Charakteren)</h4>
                  <ul class="space-y-1 text-base-content/85 list-disc list-inside font-mono text-xs">
                    <li>
                      <span class="bg-base-300 px-1 rounded">{"{{random:Kaffee, Tee, Wasser}}"}</span> /{" "}
                      <span class="bg-base-300 px-1 rounded">{"{{random_of:A|B|C}}"}</span> – wählt zufällig einen Eintrag
                    </li>
                    <li>
                      <span class="bg-base-300 px-1 rounded">{"{{roll:1d10}}"}</span>,{" "}
                      <span class="bg-base-300 px-1 rounded">{"{{roll:2d20}}"}</span>,{" "}
                      <span class="bg-base-300 px-1 rounded">{"{{roll:2d6+3}}"}</span> – würfelt RPG-Würfel
                    </li>
                    <li>
                      <span class="bg-base-300 px-1 rounded">{"{{rand:1-100}}"}</span> – Zufallszahl von–bis
                    </li>
                    <li>
                      <span class="bg-base-300 px-1 rounded">{"{{time}}"}</span>, <span class="bg-base-300 px-1 rounded">{"{{date}}"}</span>,{" "}
                      <span class="bg-base-300 px-1 rounded">{"{{timestamp}}"}</span> – Uhrzeit / Datum / Zeitstempel
                    </li>
                    <li>
                      <span class="bg-base-300 px-1 rounded">{"{{random_character: Name=Trix, neugierige Koboldin}}"}</span> /{" "}
                      <span class="bg-base-300 px-1 rounded">{"{{random_characters: 2-3, Gäste}}"}</span>{" "}
                      – erzeugt Session-Figuren direkt aus Szene oder Ort
                    </li>
                    <li>
                      <span class="bg-base-300 px-1 rounded">{"{{random_location: Name=Keller, verstecktes Gewölbe}}"}</span> /{" "}
                      <span class="bg-base-300 px-1 rounded">{"{{random_locations: 2, Nebenräume}}"}</span>{" "}
                      – erzeugt zukünftige Session-Orte direkt in der Session
                    </li>
                    <li>
                      <span class="bg-base-300 px-1 rounded">{"{{sl: Geheimer Regie-Hinweis}}"}</span> /{" "}
                      <span class="bg-base-300 px-1 rounded">{"{{gm: ...}}"}</span>{" "}
                      – geht an den Spielleiter (SL-Notizen), wird im Chat aber nicht angezeigt
                    </li>
                  </ul>
                </div>
              </div>

              <div x-show="error" class="alert alert-error py-1.5 px-2.5 text-xs" style="display: none;">
                <span x-text="error" />
              </div>

              <div class="card-actions justify-end pt-1">
                <button type="button" class="btn btn-xs btn-primary" x-on:click="closeHelpModal">Verstanden</button>
              </div>
            </div>
          </div>
        </div>

        {/* CHAT START LOADING OVERLAY */}
        <div
          x-show="creatingSession || sceneStartLoading"
          class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          style="display: none;"
        >
          <div class="card bg-base-200 border border-base-content/15 shadow-2xl max-w-sm w-full">
            <div class="card-body items-center text-center gap-3 py-6">
              <span class="loading loading-spinner loading-lg text-primary" />
              <h3 class="font-bold text-base">Szene wird eröffnet…</h3>
              <p class="text-xs opacity-70">
                Ort, Charaktere und Spielleiter bereiten den Einstieg vor.
              </p>
            </div>
          </div>
        </div>

        {/* LOCATION MEDIA MODAL (MAP & SCENE IMAGE) */}
        <div
          x-show="showLocationMediaModal && activeLocation"
          x-on:click="if ($event.target === $event.currentTarget) closeLocationMediaModal()"
          class="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4"
          style="display: none;"
        >
          <div class="card bg-base-200 border border-base-content/15 max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div class="card-body gap-3">
              <div class="flex flex-wrap justify-between items-center gap-2 border-b border-base-content/10 pb-2">
                <div class="flex items-center gap-2">
                  <h3 class="font-bold text-base" x-text="activeLocation ? activeLocation.name : ''" />
                  <div class="join">
                    <button
                      x-show="activeLocation && activeLocation.mapFile"
                      type="button"
                      class="btn btn-xs join-item"
                      x-bind:class="locationMediaTab === 'map' ? 'btn-primary' : 'btn-ghost'"
                      x-on:click="locationMediaTab = 'map'"
                      style="display: none;"
                    >
                      🗺 Karte
                    </button>
                    <button
                      x-show="activeLocation && activeLocation.imageFile"
                      type="button"
                      class="btn btn-xs join-item"
                      x-bind:class="locationMediaTab === 'image' ? 'btn-primary' : 'btn-ghost'"
                      x-on:click="locationMediaTab = 'image'"
                      style="display: none;"
                    >
                      🖼 Ortsbild
                    </button>
                  </div>
                </div>
                <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeLocationMediaModal">✕</button>
              </div>

              <div class="rounded-xl overflow-hidden border border-base-content/10 bg-base-300/40">
                <img
                  x-show="locationMediaTab === 'map' && activeLocation && activeLocation.mapFile"
                  x-bind:src="activeLocation && activeLocation.mapFile ? './api/assets/' + activeLocation.mapFile : ''"
                  class="w-full h-auto max-h-[65vh] object-contain mx-auto"
                  style="display: none;"
                />
                <img
                  x-show="locationMediaTab === 'image' && activeLocation && activeLocation.imageFile"
                  x-bind:src="activeLocation && activeLocation.imageFile ? './api/assets/' + activeLocation.imageFile : ''"
                  class="w-full h-auto max-h-[65vh] object-contain mx-auto"
                  style="display: none;"
                />
              </div>

              <p
                x-show="activeLocation && (locationMediaTab === 'map' ? activeLocation.mapPrompt : activeLocation.description)"
                class="text-xs opacity-75 leading-relaxed"
                x-text="activeLocation ? (locationMediaTab === 'map' ? (activeLocation.mapPrompt || activeLocation.description) : activeLocation.description) : ''"
                style="display: none;"
              />
            </div>
          </div>
        </div>

        {/* SETTINGS MODAL */}
        <div
          x-show="showSettingsModal"
          x-on:click="if ($event.target === $event.currentTarget) closeSettingsModal()"
          class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto"
          style="display: none;"
        >
          <div class="card bg-base-200 border border-base-content/15 max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl">
            <div class="card-body gap-4 overflow-y-auto min-h-0">
              <div class="flex justify-between items-center border-b border-base-content/10 pb-2">
                <h3 class="font-bold text-base">🛠 Einstellungen</h3>
                <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeSettingsModal">✕</button>
              </div>

              <div class="flex flex-col gap-2">
                <span class="label-text text-xs font-semibold">Chat-Schriftgröße</span>
                <div class="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    class="btn btn-xs"
                    x-bind:class="chatFontSize === 'small' ? 'btn-primary' : 'btn-outline'"
                    x-on:click="setChatFontSize('small')"
                  >
                    Klein
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs"
                    x-bind:class="chatFontSize === 'normal' ? 'btn-primary' : 'btn-outline'"
                    x-on:click="setChatFontSize('normal')"
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs"
                    x-bind:class="chatFontSize === 'large' ? 'btn-primary' : 'btn-outline'"
                    x-on:click="setChatFontSize('large')"
                  >
                    Groß
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs"
                    x-bind:class="chatFontSize === 'xlarge' ? 'btn-primary' : 'btn-outline'"
                    x-on:click="setChatFontSize('xlarge')"
                  >
                    Sehr groß
                  </button>
                </div>
                <div class="p-3 rounded-lg bg-base-100 border border-base-content/10 mt-1">
                  <p class="opacity-60 text-[10px] mb-1">Vorschau:</p>
                  <p x-bind:class="chatFontSizeClass">
                    Der Regen prasselt leise gegen die Scheibe, während ihr die nächsten Schritte besprecht.
                  </p>
                </div>
              </div>

              <div class="flex flex-col gap-2 border-t border-base-content/10 pt-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="label-text text-xs font-semibold">Sprachausgabe (TTS-Stimmen)</span>
                  <div class="flex items-center gap-1">
                    <span
                      x-show="ttsEngine === 'supertonic'"
                      class="badge badge-xs"
                      x-bind:class="ttsSupertonicAvailable ? 'badge-success' : 'badge-warning'"
                      x-text="ttsSupertonicAvailable ? '✓ Supertonic lokal aktiv' : '○ Supertonic offline'"
                      style="display: none;"
                    />
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    class="btn btn-xs"
                    x-bind:class="ttsEngine === 'browser' ? 'btn-primary' : 'btn-outline'"
                    x-on:click="setTtsEngine('browser')"
                  >
                    Browser
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs"
                    x-bind:class="ttsEngine === 'supertonic' ? 'btn-primary' : 'btn-outline'"
                    x-on:click="setTtsEngine('supertonic')"
                  >
                    Supertonic
                  </button>
                </div>
                <div class="flex flex-col gap-1">
                  <span class="text-[11px] opacity-75">Weibliche Stimme</span>
                  <div class="flex items-center gap-1.5">
                    <select
                      x-show="ttsEngine === 'browser'"
                      class="select select-xs select-bordered flex-1 min-w-0"
                      x-bind:value="ttsVoiceFemale"
                      x-on:change="setTtsVoice('female', $event.target.value)"
                    >
                      <option value="" x-bind:selected="!ttsVoiceFemale">Automatisch (Deutsch)</option>
                      <template x-for="v in availableVoices" x-bind:key="'f-' + v.uri">
                        <option
                          x-bind:value="v.uri"
                          x-bind:selected="v.uri === ttsVoiceFemale"
                          x-text="v.name + (v.lang ? ' (' + v.lang + ')' : '')"
                        />
                      </template>
                    </select>
                    <select
                      x-show="ttsEngine === 'supertonic'"
                      class="select select-xs select-bordered flex-1 min-w-0"
                      x-bind:value="ttsSupertonicFemale"
                      x-on:change="setSupertonicVoice('female', $event.target.value)"
                      style="display: none;"
                    >
                      <template x-for="v in ttsSupertonicVoices" x-bind:key="'st-f-' + v.id">
                        <option x-bind:value="v.id" x-bind:selected="v.id === ttsSupertonicFemale" x-text="v.name" />
                      </template>
                    </select>
                    <button type="button" class="btn btn-xs btn-outline shrink-0" x-on:click="previewTtsVoice('female')">
                      🔊 Hörprobe
                    </button>
                  </div>
                </div>
                <div class="flex flex-col gap-1">
                  <span class="text-[11px] opacity-75">Männliche Stimme</span>
                  <div class="flex items-center gap-1.5">
                    <select
                      x-show="ttsEngine === 'browser'"
                      class="select select-xs select-bordered flex-1 min-w-0"
                      x-bind:value="ttsVoiceMale"
                      x-on:change="setTtsVoice('male', $event.target.value)"
                    >
                      <option value="" x-bind:selected="!ttsVoiceMale">Automatisch (Deutsch)</option>
                      <template x-for="v in availableVoices" x-bind:key="'m-' + v.uri">
                        <option
                          x-bind:value="v.uri"
                          x-bind:selected="v.uri === ttsVoiceMale"
                          x-text="v.name + (v.lang ? ' (' + v.lang + ')' : '')"
                        />
                      </template>
                    </select>
                    <select
                      x-show="ttsEngine === 'supertonic'"
                      class="select select-xs select-bordered flex-1 min-w-0"
                      x-bind:value="ttsSupertonicMale"
                      x-on:change="setSupertonicVoice('male', $event.target.value)"
                      style="display: none;"
                    >
                      <template x-for="v in ttsSupertonicVoices" x-bind:key="'st-m-' + v.id">
                        <option x-bind:value="v.id" x-bind:selected="v.id === ttsSupertonicMale" x-text="v.name" />
                      </template>
                    </select>
                    <button type="button" class="btn btn-xs btn-outline shrink-0" x-on:click="previewTtsVoice('male')">
                      🔊 Hörprobe
                    </button>
                  </div>
                </div>
                <div class="flex items-center gap-2 pt-1">
                  <span class="text-[11px] opacity-75 shrink-0">Tempo</span>
                  <input
                    type="range"
                    min="0.8"
                    max="1.3"
                    step="0.05"
                    class="range range-xs flex-1"
                    x-bind:value="ttsRate"
                    x-on:input="setTtsRate($event.target.value)"
                  />
                  <span class="text-[11px] font-mono w-10 text-right" x-text="formatTtsRate(ttsRate)" />
                </div>

                <details class="collapse collapse-arrow border border-base-content/10 bg-base-200/40 rounded-lg mt-1">
                  <summary class="collapse-title text-xs font-semibold py-2 min-h-0">
                    Aussprache-Lexikon (IPA / Respelling)
                  </summary>
                  <div class="collapse-content flex flex-col gap-2 pt-1">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                      <div class="join">
                        <button
                          type="button"
                          class="btn btn-xs join-item"
                          x-bind:class="pronunciationScope === 'global' ? 'btn-primary' : 'btn-outline'"
                          x-on:click="pronunciationScope = 'global'; loadPronunciationEntries()"
                        >
                          Global
                        </button>
                        <button
                          type="button"
                          class="btn btn-xs join-item"
                          x-bind:disabled="!activeSession || !activeSession.id"
                          x-bind:class="pronunciationScope === 'session' ? 'btn-primary' : 'btn-outline'"
                          x-on:click="pronunciationScope = 'session'; loadPronunciationEntries()"
                        >
                          Aktuelles Buch
                        </button>
                      </div>
                      <div class="flex items-center gap-1.5">
                        <button type="button" class="btn btn-xs btn-outline" x-on:click="addPronunciationEntry()">
                          + Begriff
                        </button>
                        <button type="button" class="btn btn-xs btn-primary" x-on:click="savePronunciationEntries()">
                          Speichern
                        </button>
                      </div>
                    </div>
                    <p x-show="pronunciationStatus" class="text-[11px] text-info" x-text="pronunciationStatus" style="display: none;" />
                    <div class="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                      <template x-for="entry in pronunciationEntries" x-bind:key="entry.id">
                        <div class="flex flex-col gap-1 p-2 rounded border border-base-content/10 bg-base-100/70">
                          <div class="grid grid-cols-12 gap-1 items-center">
                            <input
                              type="text"
                              placeholder="Begriff"
                              class="input input-xs input-bordered col-span-4"
                              x-model="entry.term"
                            />
                            <input
                              type="text"
                              placeholder="IPA (z. B. ˈskalt)"
                              class="input input-xs input-bordered col-span-4 font-mono"
                              x-model="entry.ipa"
                              x-on:blur="validatePronunciationEntry(entry)"
                            />
                            <input
                              type="text"
                              placeholder="Respelling"
                              class="input input-xs input-bordered col-span-4"
                              x-model="entry.respelling"
                            />
                          </div>
                          <div class="flex items-center justify-between gap-1 text-[10px]">
                            <div class="flex items-center gap-2">
                              <select class="select select-xs select-bordered h-6 min-h-0" x-model="entry.language">
                                <option value="de">de</option>
                                <option value="en">en</option>
                              </select>
                              <label class="flex items-center gap-1 cursor-pointer">
                                <input type="checkbox" class="checkbox checkbox-xs" x-model="entry.caseSensitive" />
                                <span>Groß/Klein</span>
                              </label>
                            </div>
                            <div class="flex items-center gap-1">
                              <button
                                type="button"
                                class="btn btn-xs btn-ghost px-1.5"
                                title="IPA über Wiktionary nachschlagen"
                                x-on:click="lookupPronunciationIpa(entry)"
                              >
                                🔍 IPA
                              </button>
                              <button
                                type="button"
                                class="btn btn-xs btn-ghost px-1.5"
                                title="Mit aktiver Engine vorhören"
                                x-on:click="previewPronunciationEntry(entry)"
                              >
                                🔊
                              </button>
                              <button
                                type="button"
                                class="btn btn-xs btn-ghost text-error px-1.5"
                                title="Eintrag entfernen"
                                x-on:click="removePronunciationEntry(entry.id)"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                          <p
                            x-show="pronunciationValidation[entry.id] && !pronunciationValidation[entry.id].valid"
                            class="text-[10px] text-warning font-mono"
                            x-text="'Unbekannte Phoneme: ' + (pronunciationValidation[entry.id] && pronunciationValidation[entry.id].unknownPhonemes ? pronunciationValidation[entry.id].unknownPhonemes.join(', ') : '')"
                            style="display: none;"
                          />
                        </div>
                      </template>
                      <p x-show="pronunciationEntries.length === 0" class="text-[11px] opacity-60 py-1">
                        Noch keine Einträge in diesem Scope.
                      </p>
                    </div>
                  </div>
                </details>
                <label class="flex items-center gap-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    class="checkbox checkbox-xs checkbox-primary"
                    x-bind:checked="ttsStopOnHide"
                    x-on:change="setTtsStopOnHide($event.target.checked)"
                  />
                  <span class="text-[11px] opacity-80">Bei Display-Aus / App-Wechsel automatisch stoppen</span>
                </label>
                <div class="flex justify-end pt-1">
                  <button
                    type="button"
                    class="btn btn-xs btn-ghost border border-base-content/15"
                    x-on:click="resetTtsAudioOutput"
                    title="Bindet die Audio-Ausgabe neu an das aktuelle Standard-Gerät (z. B. Bluetooth/Auto)"
                  >
                    🔄 Audio-Ausgang neu binden
                  </button>
                </div>
              </div>

              <div x-show="error" class="alert alert-error py-1.5 px-2.5 text-xs" style="display: none;">
                <span x-text="error" />
              </div>

              <div class="card-actions justify-end pt-1">
                <button type="button" class="btn btn-xs btn-primary" x-on:click="closeSettingsModal">Fertig</button>
              </div>
            </div>
          </div>
        </div>

        {/* CLONE SESSION MODAL */}
        <div
          x-show="showCloneModal"
          x-on:click="if ($event.target === $event.currentTarget) closeCloneModal()"
          class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          style="display: none;"
        >
          <form
            x-on:submit="submitCloneSession"
            class="card bg-base-200 border border-base-content/15 max-w-md w-full max-h-[90dvh] overflow-y-auto shadow-2xl"
          >
            <div class="card-body gap-4">
              <div class="flex justify-between items-center border-b border-base-content/10 pb-2">
                <h3 class="font-bold text-base">Szene klonen</h3>
                <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeCloneModal">✕</button>
              </div>

              <label class="flex flex-col gap-1 w-full">
                <span class="label-text text-xs mb-1">Neuer Szenen-Name</span>
                <input
                  type="text"
                  class="input input-sm input-bordered w-full"
                  x-model="cloneForm.title"
                  required
                />
              </label>

              <label class="label cursor-pointer justify-start gap-2.5">
                <input type="checkbox" class="checkbox checkbox-xs checkbox-primary" x-model="cloneForm.includeHistory" />
                <span class="label-text text-xs">
                  Chat-Verlauf mitkopieren <span class="opacity-60">(aus = nur Startbedingungen, frisch starten)</span>
                </span>
              </label>

              <div class="card-actions justify-end gap-2 pt-1">
                <button type="button" class="btn btn-sm btn-ghost" x-on:click="closeCloneModal">Abbrechen</button>
                <button type="submit" class="btn btn-sm btn-primary" x-bind:disabled="cloneLoading">
                  <span x-show="cloneLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                  <span>Klonen</span>
                </button>
              </div>
            </div>
          </form>
          <div
            x-show="lightboxImage"
            x-on:click="if ($event.target === $event.currentTarget) closeImageLightbox()"
            class="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            style="display: none;"
          >
            <div class="relative max-w-3xl w-full bg-base-200 rounded-2xl border border-base-content/20 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
              <div class="flex items-center justify-between px-4 py-2.5 border-b border-base-content/10">
                <span
                  class="text-xs font-mono opacity-80 truncate pr-4"
                  x-text="lightboxImage ? (lightboxImage.label || lightboxImage.fileName) : ''"
                />
                <button
                  type="button"
                  class="btn btn-circle btn-xs btn-ghost"
                  x-on:click="closeImageLightbox()"
                  aria-label="Schließen"
                >
                  ✕
                </button>
              </div>
              <div class="flex-1 min-h-0 flex items-center justify-center bg-black/40 p-3 overflow-auto">
                <img
                  x-bind:src="lightboxImage ? './api/assets/' + lightboxImage.fileName : ''"
                  class="max-h-[70vh] max-w-full w-auto h-auto rounded-lg object-contain"
                />
              </div>
              <div
                x-show="lightboxImage"
                class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-base-content/10 bg-base-200"
              >
                <div class="flex flex-wrap gap-2">
                  <button
                    x-show="lightboxImage && lightboxImage.entityType !== 'locations'"
                    type="button"
                    class="btn btn-xs btn-primary"
                    x-on:click="lightboxImage && activateEntityImage(lightboxImage.entityType, lightboxImage.entityId, lightboxImage.fileName, 'portrait').then(() => closeImageLightbox())"
                  >
                    ✓ Als aktives Porträt setzen
                  </button>
                  <button
                    x-show="lightboxImage && lightboxImage.entityType === 'locations'"
                    type="button"
                    class="btn btn-xs btn-outline"
                    x-on:click="lightboxImage && activateEntityImage('locations', lightboxImage.entityId, lightboxImage.fileName, 'image').then(() => closeImageLightbox())"
                  >
                    🖼 Als Ortsbild setzen
                  </button>
                  <button
                    x-show="lightboxImage && lightboxImage.entityType === 'locations'"
                    type="button"
                    class="btn btn-xs btn-primary"
                    x-on:click="lightboxImage && activateEntityImage('locations', lightboxImage.entityId, lightboxImage.fileName, 'map').then(() => closeImageLightbox())"
                  >
                    🗺 Als Karte/Skizze setzen
                  </button>
                </div>
                <button
                  type="button"
                  class="btn btn-xs btn-error btn-outline"
                  x-on:click="lightboxImage && deleteEntityImage(lightboxImage.entityType, lightboxImage.entityId, lightboxImage.fileName).then(() => closeImageLightbox())"
                >
                  🗑 Aus Archiv löschen
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div
        x-data="freeChat"
        x-show="$store.skaldApp.mode === 'chat'"
        class="flex flex-1 min-h-0 overflow-hidden relative"
        style="display: none;"
      >
        <FreeChatView />
      </div>
    </div>
  );
};
