/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ModelSelect } from "@sleipnir/core";

/** Formular zum Anlegen und Bearbeiten einer Szenen-Vorlage. */
export const SceneTemplateEditor = () => (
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
);
