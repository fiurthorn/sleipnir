/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Notizen-Arbeitsbereich mit Tag-Leiste, Startscreen, CodeMirror-Editor und Vorschau inkl. Rezept-Skalierer. */
export const NotesEditorView = () => (
  <>
    {/* Note Tags Bar */}
    <div
      x-show="appMode === 'notes' && notePath"
      class="px-3 md:px-6 py-1.5 border-b border-base-content/10 bg-base-200/40 flex flex-col gap-2"
      style="display: none;"
    >
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-xs opacity-60 mr-0.5" title="Tags dieser Notiz">🏷️</span>

        <template x-for="tag in noteTags" x-bind:key="tag">
          <span
            class="badge badge-sm gap-1 font-medium"
            x-bind:class="isNsfwTag(tag) ? 'badge-error text-error-content' : 'badge-primary badge-outline'"
          >
            <button
              type="button"
              class="hover:underline cursor-pointer"
              x-on:click="toggleTagFilter(tag)"
              x-text="tag"
              title="In Sidebar nach diesem Tag filtern"
            >
            </button>
            <button
              type="button"
              x-show="viewMode !== 'preview'"
              class="opacity-70 hover:opacity-100 cursor-pointer ml-0.5"
              x-on:click="removeNoteTag(tag)"
              title="Tag entfernen"
            >
              ✕
            </button>
          </span>
        </template>

        <span
          x-show="noteTags.length === 0"
          class="text-[11px] opacity-50 italic"
        >
          Keine Tags
        </span>

        <button
          type="button"
          x-show="viewMode !== 'preview'"
          class="btn btn-ghost btn-xs text-[11px] ml-1"
          x-on:click="showTagPicker = !showTagPicker"
          x-bind:disabled="isSaving"
        >
          <span x-text="showTagPicker ? '✕ Schließen' : '+ Tag'"></span>
        </button>

        <button
          type="button"
          x-show="viewMode !== 'preview'"
          class="btn btn-ghost btn-xs text-[11px] ml-auto gap-1"
          x-on:click="openMoveModal(notePath)"
          title="Aktuelle Notiz in einen anderen Ordner verschieben"
        >
          📦 <span class="hidden sm:inline">Verschieben</span>
        </button>
      </div>

      {/* Tag Picker Dropdown Panel */}
      <div
        x-show="showTagPicker && viewMode !== 'preview'"
        class="p-2 rounded-lg bg-base-100 border border-base-content/15 shadow-sm flex flex-wrap gap-1.5 max-h-40 overflow-y-auto"
        style="display: none;"
      >
        <template x-for="tagDef in availableTagsToAdd" x-bind:key="tagDef.tag">
          <button
            type="button"
            class="badge badge-sm cursor-pointer transition hover:scale-105"
            x-bind:class="isNsfwTag(tagDef.tag) ? 'badge-error badge-outline' : 'badge-ghost border-base-content/20 hover:border-primary'"
            x-on:click="addNoteTag(tagDef.tag)"
            x-bind:title="tagDef.category"
            x-text="tagDef.tag"
          >
          </button>
        </template>
        <span
          x-show="availableTagsToAdd.length === 0"
          class="text-xs opacity-50"
        >
          Alle verfügbaren Tags sind bereits zugewiesen.
        </span>
      </div>
    </div>

    <div x-show="appMode === 'notes'" class="flex-1 flex overflow-hidden">
      {/* Empty / Start Screen */}
      <div
        x-show="!notePath"
        class="flex-1 flex flex-col items-center justify-center p-6 text-center bg-base-100 gap-3"
        style="display: none;"
      >
        <span class="text-4xl">📝</span>
        <h2 class="font-bold text-lg">Willkommen in NoteMate</h2>
        <p class="text-xs text-base-content/65 max-w-sm">
          Wähle links eine Notiz aus oder lege direkt eine neue Notiz an.
        </p>
        <button
          type="button"
          class="btn btn-primary btn-sm mt-1"
          x-on:click="createNoteInRoot()"
        >
          + Neue Notiz
        </button>
      </div>

      {/* Editor Pane */}
      <div
        class="flex-1 flex flex-col bg-base-100 overflow-hidden relative border-r border-base-content/5"
        x-show="notePath && (viewMode === 'edit' || viewMode === 'split')"
      >
        {/* CodeMirror Markdown Editor with Clipboard Paste & Drop */}
        <div
          x-init="initNoteEditor($el)"
          class="flex-1 min-h-0 overflow-hidden bg-transparent text-base-content/90"
        />

        {/* Footer Statusbar */}
        <div class="px-3 sm:px-6 py-2 border-t border-base-content/5 bg-base-200/30 flex justify-between items-center text-[10px] sm:text-[11px] opacity-60 font-mono">
          <div class="flex gap-3 sm:gap-4">
            <span>
              Zeichen: <strong x-text="charCount"></strong>
            </span>
            <span>
              Wörter: <strong x-text="wordCount"></strong>
            </span>
          </div>
          <div class="hidden sm:inline">
            💡 <code>Strg+V</code> für Bilder • <code>Strg+S</code> zum Speichern
          </div>
        </div>
      </div>

      {/* Preview Pane */}
      <div
        class="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 bg-base-100 text-base-content"
        x-show="notePath && (viewMode === 'preview' || viewMode === 'split')"
      >
        <div class="max-w-[58rem] mx-auto">
          {/* Recipe Portion Scaler Banner (Sticky on scroll) */}
          <template x-if="recipeBaseServings">
            <div class="sticky top-0 z-20 mb-6 p-3.5 rounded-xl bg-base-200/95 backdrop-blur-md border border-primary/25 flex flex-wrap items-center justify-between gap-3 shadow-md select-none transition-all">
              <div class="flex items-center gap-2.5">
                <span class="text-2xl">🍳</span>
                <div>
                  <div class="font-bold text-xs text-primary flex items-center gap-1.5">
                    <span>Rezept-Skalierung</span>
                    <span
                      x-show="recipeCurrentServings !== recipeBaseServings"
                      class="badge badge-warning badge-xs font-mono font-medium"
                    >
                      skaliert
                    </span>
                  </div>
                  <div class="text-[11px] opacity-60">
                    Basis: <strong x-text="recipeBaseServings"></strong> Portionen
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  x-show="recipeCurrentServings !== recipeBaseServings"
                  class="btn btn-ghost btn-xs text-[11px] opacity-60 hover:opacity-100 font-mono"
                  x-on:click="resetServings()"
                  title="Auf Original zurücksetzen"
                  style="display: none;"
                >
                  ↺ Reset
                </button>

                <div class="join border border-base-content/20 rounded-lg bg-base-100 shadow-sm items-center h-7 overflow-hidden">
                  <button
                    type="button"
                    class="join-item btn btn-xs btn-ghost h-full px-2.5 font-bold rounded-none"
                    x-on:click="decrementServings()"
                    x-bind:disabled="recipeCurrentServings <= 1"
                    title="Eine Portion weniger"
                  >
                    -
                  </button>
                  <div class="join-item flex items-center px-1 h-full bg-transparent">
                    <input
                      type="number"
                      min="1"
                      step="any"
                      x-model="recipeCurrentServings"
                      class="w-12 bg-transparent text-center font-mono font-bold text-xs p-0 m-0 border-none outline-none focus:outline-none focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      title="Portionen oder Mehlmenge (z.B. 1375)"
                    />
                    <span class="text-[11px] opacity-60 pl-0.5 pr-1 font-normal select-none">
                      Port.
                    </span>
                  </div>
                  <button
                    type="button"
                    class="join-item btn btn-xs btn-ghost h-full px-2.5 font-bold rounded-none"
                    x-on:click="incrementServings()"
                    title="Eine Portion mehr"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </template>

          <article
            class="prose prose-base markdown-body"
            x-html="renderMarkdown(noteContent, recipeCurrentServings)"
            x-on:click="handlePreviewClick($event)"
          >
          </article>
        </div>
      </div>
    </div>
  </>
);
