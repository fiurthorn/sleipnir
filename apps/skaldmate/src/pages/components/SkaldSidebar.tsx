/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { LOGO_WORDMARK, LOGO_WORDMARK_LIGHT } from "@sleipnir/core";

/** Linke Sidebar mit Navigationstabs (Chats, Szenen, Charaktere, Personas, Orte, Spielleiter). */
export const SkaldSidebar = () => (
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
);
