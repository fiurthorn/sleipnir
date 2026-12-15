/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Formular zum Anlegen und Bearbeiten eines Ortes inkl. Baum-Hierarchie, Karte und Bildarchiv. */
export const LocationEditor = () => (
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
);
