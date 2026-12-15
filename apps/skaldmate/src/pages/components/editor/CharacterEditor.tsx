/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ModelSelect } from "@sleipnir/core";
import { VoiceConfigFields } from "../VoiceConfigFields.tsx";

/** Formular zum Anlegen und Bearbeiten eines Charakters. */
export const CharacterEditor = () => (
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
);
