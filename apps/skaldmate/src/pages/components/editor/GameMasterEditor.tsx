/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ModelSelect } from "@sleipnir/core";
import { VoiceConfigFields } from "../VoiceConfigFields.tsx";

/** Formular zum Anlegen und Bearbeiten eines Spielleiters. */
export const GameMasterEditor = () => (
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
);
