/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ModelSelect } from "@sleipnir/core";

/** Setup-Ansicht für eine neue Rollenspiel-Szene (View B). */
export const SkaldNewSessionView = () => (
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
);
