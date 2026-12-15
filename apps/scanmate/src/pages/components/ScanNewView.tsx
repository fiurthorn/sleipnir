/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Erfassungs-Tab für neue Scans, Seiten-Galerie, KI-Analyse und Agent-Queue. */
export const ScanNewView = () => (
  <div
    x-show="activeTab === 'new'"
    class="flex-1 flex flex-col p-3 md:p-6 overflow-y-auto"
  >
    <div class="max-w-5xl mx-auto w-full flex flex-col gap-6">
      {/* Header & Aktionen */}
      <div class="flex justify-between items-center border-b border-base-content/10 pb-4">
        <div>
          <h2 class="text-lg sm:text-xl font-black text-base-content">
            Neues Dokument erfassen
          </h2>
          <p class="text-xs opacity-60">
            Seiten scannen und direkt in die Agent-Queue legen
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            x-on:click="activeTab = 'archive'"
            class="btn btn-ghost btn-xs sm:btn-sm"
          >
            Abbrechen
          </button>
          <button
            type="button"
            x-on:click="queueCurrentScan()"
            x-bind:disabled="pages.length === 0 || isSaving"
            class="btn btn-primary btn-xs sm:btn-sm gap-2 font-bold shadow-md"
          >
            <span x-show="!isSaving">📥 In Agent-Queue legen</span>
            <span
              x-show="isSaving"
              class="loading loading-spinner loading-xs"
            >
            </span>
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Linke Seite: Seiten-Galerie */}
        <div class="md:col-span-6 flex flex-col gap-4">
          <div class="bg-base-200 border border-base-content/10 rounded-2xl p-4 flex flex-col gap-3">
            <div class="flex justify-between items-center">
              <span class="text-xs font-bold uppercase tracking-wider opacity-70">
                Gescannte Seiten (<span x-text="pages.length"></span>)
              </span>
              <button
                type="button"
                x-on:click="openScannerForPage(-1)"
                class="btn btn-primary btn-xs font-bold"
              >
                + Seite scannen
              </button>
            </div>

            <template x-if="pages.length === 0">
              <div class="border border-dashed border-base-content/20 rounded-xl p-8 text-center bg-base-100/50">
                <div class="text-3xl mb-2">📸</div>
                <p class="text-xs opacity-70 mb-3">
                  Noch keine Seiten erfasst.
                </p>
                <button
                  type="button"
                  x-on:click="openScannerForPage(-1)"
                  class="btn btn-outline btn-primary btn-xs"
                >
                  Kamera starten
                </button>
              </div>
            </template>

            <div class="grid grid-cols-2 gap-3">
              <template
                x-for="(page, idx) in pages"
                {...{ ":key": "page.id" }}
              >
                <div class="bg-base-100 rounded-xl border border-base-content/10 overflow-hidden group shadow-2xs">
                  <div class="aspect-3/4 bg-base-300 flex items-center justify-center overflow-hidden">
                    <img
                      {...{ ":src": "page.dataUrl" }}
                      class="w-full h-full object-contain"
                    />
                  </div>
                  <div class="p-2 flex justify-between items-center text-xs bg-base-200/50">
                    <span
                      class="font-bold text-[11px]"
                      x-text="'S. ' + (idx + 1)"
                    >
                    </span>
                    <div class="flex items-center gap-1">
                      <button
                        type="button"
                        x-on:click="openScannerForPage(idx)"
                        class="btn btn-ghost btn-xs btn-square"
                        title="Erneut zuschneiden"
                      >
                        ✂
                      </button>
                      <button
                        type="button"
                        x-on:click="removePage(idx)"
                        class="btn btn-ghost btn-xs btn-square text-error"
                        title="Löschen"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>

        {/* Rechte Seite: Label & Warteschlange */}
        <div class="md:col-span-6 flex flex-col gap-4">
          <div class="bg-base-200 border border-base-content/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
            <div class="text-xs font-bold uppercase tracking-wider opacity-70 border-b border-base-content/10 pb-2">
              Agent-Queue Übergabe
            </div>

            <div class="form-control">
              <label class="label py-1 text-[11px] opacity-70 font-bold">
                Optionales Label
              </label>
              <input
                type="text"
                x-model="queueLabel"
                placeholder="z.B. Stromrechnung, Steuerbescheid..."
                class="input input-bordered input-sm text-xs"
              />
            </div>

            <p class="text-[11px] opacity-70 leading-relaxed">
              Der Scan landet in der Pending-Queue. Dein Agent analysiert die Seiten einheitlich und legt das Dokument nach{" "}
              <code>Kategorie/Absender/Jahr</code> im Archiv ab.
            </p>

            <button
              type="button"
              x-on:click="queueCurrentScan()"
              x-bind:disabled="pages.length === 0 || isSaving"
              class="btn btn-primary btn-sm w-full gap-2 font-bold shadow-sm mt-1"
            >
              <span x-show="!isSaving">📥 In Agent-Queue legen</span>
              <span
                x-show="isSaving"
                class="loading loading-spinner loading-xs"
              >
              </span>
            </button>
          </div>

          {/* Offene Queue */}
          <div class="bg-base-200 border border-base-content/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
            <div class="flex items-center justify-between border-b border-base-content/10 pb-2 gap-2">
              <span class="text-xs font-bold uppercase tracking-wider opacity-70">
                Offene Agent-Queue (<span x-text="pendingScans.length"></span>)
              </span>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  x-show="pendingScans.length > 0"
                  x-bind:disabled="isClearingQueue"
                  x-on:click="clearAllPendingScans()"
                  class="btn btn-ghost btn-xs text-error"
                  title="Gesamte Queue leeren"
                >
                  <span x-text="isClearingQueue ? 'Löscht…' : 'Alles löschen'"></span>
                </button>
                <button
                  type="button"
                  x-on:click="loadPendingScans()"
                  class="btn btn-ghost btn-xs font-mono"
                >
                  ↻
                </button>
              </div>
            </div>

            <template x-if="pendingScans.length === 0">
              <p class="text-xs opacity-50 italic py-2">
                Keine wartenden Scans in der Queue.
              </p>
            </template>

            <div class="flex flex-col gap-2 max-h-64 overflow-y-auto">
              <template
                x-for="item in pendingScans"
                {...{ ":key": "item.id" }}
              >
                <div class="bg-base-100 border border-base-content/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div class="min-w-0">
                    <div
                      class="font-semibold truncate"
                      x-text="item.label || item.id"
                    >
                    </div>
                    <div class="text-[10px] opacity-60 font-mono">
                      <span x-text="item.pageCount + ' Seite(n)'"></span>
                      {" · "}
                      <span x-text="item.createdAt.slice(0, 16).replace('T', ' ')"></span>
                    </div>
                  </div>
                  <button
                    type="button"
                    x-on:click="deletePendingScanItem(item.id)"
                    class="btn btn-ghost btn-xs btn-square text-error shrink-0"
                    title="Aus Queue entfernen"
                  >
                    ✕
                  </button>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);
