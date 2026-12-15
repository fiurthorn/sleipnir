/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Dokument-Detailansicht im Archiv-Tab inkl. Metadaten, Vorschau und Volltext. */
export const ScanArchiveView = () => (
  <div
    x-show="activeTab === 'archive'"
    class="flex-1 flex flex-col p-3 md:p-6 overflow-y-auto"
  >
    <template x-if="activeDoc">
      <div class="max-w-5xl mx-auto w-full flex flex-col gap-6">
        {/* Header Box */}
        <div class="bg-base-200 border border-base-content/10 rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row justify-between items-start gap-4">
          <div>
            <div class="flex flex-wrap items-center gap-2 mb-2">
              <span
                class="badge badge-primary font-bold"
                x-text="activeDoc.category"
              >
              </span>
              <span
                class="text-xs opacity-60"
                x-text="formatDocDate(activeDoc)"
              >
              </span>
              <span
                class="badge badge-ghost text-xs font-mono"
                x-text="activeDoc.pageCount + ' Seite(n)'"
              >
              </span>
              <span
                x-show="activeDoc.targetPath"
                class="badge badge-outline text-xs font-mono whitespace-nowrap max-w-full"
                x-bind:title="activeDoc.targetPath"
                x-text="'📁 ' + formatShortPath(activeDoc.targetPath)"
              >
              </span>
              <span
                x-show="activeDoc.reviewed === false"
                class="badge badge-warning badge-sm font-semibold"
                style="display: none;"
              >
                Zu prüfen
              </span>
              <span
                x-show="activeDoc.inactive === true"
                class="badge badge-neutral badge-sm font-semibold"
                style="display: none;"
              >
                Inaktiv
              </span>
            </div>
            <h2
              class="text-xl sm:text-2xl font-black text-base-content"
              x-text="activeDoc.title"
            >
            </h2>
            <p
              x-show="activeDoc.sender"
              class="text-xs sm:text-sm opacity-80 mt-1"
            >
              Absender:{" "}
              <span
                class="font-semibold"
                x-text="activeDoc.sender"
              >
              </span>
            </p>
          </div>

          <div class="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            <button
              type="button"
              x-show="activeDoc.reviewed === false"
              x-on:click="markDocumentReviewed(activeDoc)"
              class="btn btn-success btn-xs sm:btn-sm gap-1"
              title="Beleg als geprüft markieren"
              style="display: none;"
            >
              <span>✓ Geprüft</span>
            </button>
            <button
              type="button"
              x-on:click="toggleDocumentInactive(activeDoc)"
              class="btn btn-ghost btn-xs sm:btn-sm gap-1"
              x-bind:class="activeDoc.inactive ? 'text-success' : 'opacity-75'"
              x-bind:title="activeDoc.inactive ? 'Dokument reaktivieren' : 'Dokument als inaktiv ausblenden'"
            >
              <span x-text="activeDoc.inactive ? '↺ Reaktivieren' : '🗄️ Inaktiv'"></span>
            </button>
            <button
              type="button"
              x-on:click="openEditModal(activeDoc)"
              class="btn btn-outline btn-xs sm:btn-sm gap-1"
              title="Metadaten bearbeiten"
            >
              <span>✎ Bearbeiten</span>
            </button>
            <button
              type="button"
              x-on:click="moveDocumentPrompt(activeDoc)"
              class="btn btn-outline btn-xs sm:btn-sm gap-1"
              title="Dokument in anderen Ordner verschieben"
            >
              <span>📁 Verschieben</span>
            </button>
            <button
              type="button"
              x-on:click="copyDocDeeplink(activeDoc)"
              class="btn btn-outline btn-xs sm:btn-sm gap-1"
              title="Deeplink zu diesem Dokument kopieren"
            >
              <span x-text="deeplinkCopied ? '✓ Kopiert' : '🔗 Link'"></span>
            </button>
            <a
              x-bind:href="getPdfUrl(activeDoc)"
              target="_blank"
              class="btn btn-outline btn-xs sm:btn-sm gap-1.5"
              title="PDF in neuem Tab öffnen"
            >
              <span>Öffnen ↗</span>
            </a>
            <a
              x-bind:href="getPdfUrl(activeDoc)"
              download
              class="btn btn-primary btn-xs sm:btn-sm gap-1.5"
              title="PDF herunterladen"
            >
              <span>Download ⬇</span>
            </a>
            <button
              type="button"
              x-on:click="deleteDoc(activeDoc)"
              class="btn btn-ghost btn-xs sm:btn-sm btn-square text-error"
              title="Dokument löschen"
            >
              🗑
            </button>
          </div>
        </div>

        {/* Inhaltsanalyse & Details Grid */}
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Metadaten Spalte */}
          <div class="flex flex-col gap-4">
            {/* Betrag / Fälligkeit Box */}
            <div class="bg-base-200 border border-base-content/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
              <div class="text-xs font-bold uppercase tracking-wider opacity-60">
                Finanzen & Fristen
              </div>
              <div class="flex justify-between items-center">
                <span class="text-xs opacity-70">Betrag:</span>
                <span
                  class="text-base sm:text-lg font-black text-success"
                  x-text="formatAmount(activeDoc.totalAmount)"
                >
                </span>
              </div>
              <div class="flex justify-between items-center">
                <span class="text-xs opacity-70">Fälligkeit:</span>
                <span
                  class="text-xs font-bold text-error"
                  x-text="activeDoc.dueDate || '—'"
                >
                </span>
              </div>
              <div class="flex justify-between items-center">
                <span class="text-xs opacity-70">Empfänger:</span>
                <span
                  class="text-xs font-medium"
                  x-text="activeDoc.recipient || '—'"
                >
                </span>
              </div>
            </div>

            {/* Tags */}
            <div class="bg-base-200 border border-base-content/10 rounded-2xl p-4 sm:p-5">
              <div class="text-xs font-bold uppercase tracking-wider opacity-60 mb-2">
                Schlagwörter
              </div>
              <div class="flex flex-wrap gap-1.5">
                <template
                  x-for="t in activeDoc.tags"
                  {...{ ":key": "t" }}
                >
                  <span
                    class="badge badge-neutral badge-sm"
                    x-text="'#' + t"
                  >
                  </span>
                </template>
                <span
                  x-show="!activeDoc.tags || activeDoc.tags.length === 0"
                  class="text-xs opacity-40 italic"
                >
                  Keine Tags vorhanden
                </span>
              </div>
            </div>

            {/* KI Zusammenfassung */}
            <div class="bg-base-200 border border-base-content/10 rounded-2xl p-4 sm:p-5">
              <div class="text-xs font-bold uppercase tracking-wider text-primary mb-2">
                ✨ KI-Zusammenfassung
              </div>
              <p
                class="text-sm sm:text-xs leading-relaxed opacity-80"
                x-text="activeDoc.summary || 'Keine Zusammenfassung hinterlegt.'"
              >
              </p>
            </div>
          </div>

          {/* Beleg-Vorschau Spalte (2 Spalten breit, klickbar zum PDF-Öffnen auf allen Geräten) */}
          <div class="md:col-span-2 flex flex-col gap-4">
            <div class="bg-base-200 border border-base-content/10 rounded-2xl overflow-hidden max-w-[600px] flex flex-col">
              <div class="p-3 bg-base-300 border-b border-base-content/10 flex justify-between items-center text-xs">
                <span
                  class="font-mono opacity-60 truncate"
                  x-text="activeDoc.fileNamePdf"
                >
                </span>
                <span class="badge badge-xs shrink-0">Vorschau · Seite 1</span>
              </div>
              <a
                x-bind:href="getPdfUrl(activeDoc)"
                target="_blank"
                class="block relative group bg-base-100 overflow-hidden"
                title="Volles PDF im Browser öffnen"
              >
                <img
                  x-show="!previewError"
                  x-bind:src="getPreviewUrl(activeDoc)"
                  x-on:error="previewError = true"
                  alt="Beleg-Vorschau"
                  class="w-full h-auto max-h-[380px] object-cover object-top transition group-hover:opacity-90"
                />
                <div
                  x-show="previewError"
                  class="p-8 text-center text-xs opacity-70 flex flex-col items-center gap-2"
                  style="display: none;"
                >
                  <span class="text-3xl">📄</span>
                  <span>Vorschau-Bild nicht vorhanden · PDF öffnen ↗</span>
                </div>
                <div
                  x-show="!previewError"
                  class="absolute bottom-2 right-2 badge badge-neutral badge-sm shadow-md opacity-90 group-hover:badge-primary transition"
                >
                  🔍 PDF öffnen ↗
                </div>
              </a>
            </div>

            {/* Volltext Transkript */}
            <div
              x-show="activeDoc.ocrText"
              class="collapse collapse-arrow bg-base-200 border border-base-content/10 rounded-2xl"
            >
              <input type="checkbox" />
              <div class="collapse-title text-xs font-bold">
                📄 OCR-Transkript / Volltext anzeigen
              </div>
              <div class="collapse-content">
                <pre
                  class="text-[11px] font-mono whitespace-pre-wrap max-h-60 overflow-y-auto bg-base-100 p-3 rounded-xl border border-base-content/5"
                  x-text="activeDoc.ocrText"
                ></pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <template x-if="!activeDoc">
      <div class="h-full flex flex-col items-center justify-center text-center opacity-60 p-8">
        <span class="text-5xl mb-3">📑</span>
        <h3 class="font-bold text-lg">Kein Dokument ausgewählt</h3>
        <p class="text-xs max-w-sm mt-1 mb-4">
          Wähle ein Dokument aus der linken Seitenleiste oder erfasse einen neuen Scan.
        </p>
        <button
          type="button"
          x-on:click="openNewScan()"
          class="btn btn-primary btn-sm"
        >
          + Neues Dokument erfassen
        </button>
      </div>
    </template>
  </div>
);
