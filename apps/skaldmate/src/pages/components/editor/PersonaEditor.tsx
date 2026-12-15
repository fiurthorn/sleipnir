/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { VoiceConfigFields } from "../VoiceConfigFields.tsx";

/** Formular zum Anlegen und Bearbeiten einer Spieler-Persona. */
export const PersonaEditor = () => (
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
);
