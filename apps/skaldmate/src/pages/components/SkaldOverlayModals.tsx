/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Overlay-Modale für Szenenstart-Loader, Orts-Medien, Session-Klonen und Bild-Lightbox. */
export const SkaldOverlayModals = () => (
  <>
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
    </div>

    {/* IMAGE LIGHTBOX OVERLAY */}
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
  </>
);
