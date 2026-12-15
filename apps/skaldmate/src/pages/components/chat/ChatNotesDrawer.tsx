/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ModelSelect } from "@sleipnir/core";

/** Aufklappbares Szenen-Notiz-Panel im aktiven Chat (Ort, Cast, Zustand, Tasche, SL-Notizen, Prompt-Vorschau). */
export const ChatNotesDrawer = () => (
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
);
