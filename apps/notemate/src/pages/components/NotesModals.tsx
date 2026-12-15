/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Modale für Kanban-Karten, Verschieben von Notizen/Ordnern und NSFW-Freischaltung. */
export const NotesModals = () => (
  <>
    {/* Kanban Card Create / Edit Modal */}
    <div
      x-show="kanbanCardModalOpen"
      x-on:click="closeKanbanCardModal()"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      style="display: none;"
    >
      <div
        class="bg-base-100 border border-base-content/15 rounded-xl shadow-2xl max-w-md w-full p-5 flex flex-col gap-3"
        x-on:click="$event.stopPropagation()"
      >
        <h3
          class="font-bold text-base"
          x-text="kanbanEditingCardId ? 'Karte bearbeiten' : 'Neue Karte'"
        >
        </h3>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium opacity-75">Titel</label>
          <input
            type="text"
            class="input input-bordered input-sm w-full"
            placeholder="Kurzer Titel..."
            x-model="kanbanCardFormTitle"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium opacity-75">Liste</label>
          <select
            class="select select-bordered select-sm w-full"
            x-model="kanbanCardFormColumn"
          >
            <template x-for="col in kanbanColumns" x-bind:key="col">
              <option x-bind:value="col" x-text="col"></option>
            </template>
          </select>
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium opacity-75">
            Fälligkeitsdatum (optional)
          </label>
          <div class="flex items-center gap-2">
            <input
              type="date"
              class="input input-bordered input-sm flex-1 font-mono text-xs"
              x-model="kanbanCardFormDueDate"
            />
            <button
              type="button"
              x-show="kanbanCardFormDueDate && !kanbanCardFormRecurrence && !kanbanCardRecurrencePickerOpen"
              x-on:click="kanbanCardRecurrencePickerOpen = true"
              class="btn btn-sm btn-outline shrink-0"
            >
              🔁 Wiederholen
            </button>
          </div>
          <select
            x-show="kanbanCardFormDueDate && (kanbanCardFormRecurrence || kanbanCardRecurrencePickerOpen)"
            x-model="kanbanCardFormRecurrence"
            class="select select-bordered select-sm w-full text-xs mt-1"
          >
            <option value="">Einmalig (keine Wiederholung)</option>
            <option value="weekly">Wöchentlich</option>
            <option value="monthly">Monatlich</option>
            <option value="quarterly">Quartalsweise</option>
            <option value="yearly">Jährlich</option>
          </select>
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium opacity-75">
            Tags (kommagetrennt)
          </label>
          <input
            type="text"
            class="input input-bordered input-sm w-full font-mono text-xs"
            placeholder="z. B. Projekt, Dringend"
            x-model="kanbanCardFormTags"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium opacity-75">
            Beschreibung (Markdown)
          </label>
          <textarea
            rows="4"
            class="textarea textarea-bordered textarea-sm w-full font-mono text-xs"
            placeholder="Notiz verlinken: [Titel](?note=Pfad/Notiz.md)"
            x-model="kanbanCardFormDescription"
          >
          </textarea>
        </div>

        <div class="flex justify-end gap-2 mt-1">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            x-on:click="closeKanbanCardModal()"
          >
            Abbrechen
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            x-on:click="saveKanbanCard()"
          >
            Speichern
          </button>
        </div>
      </div>
    </div>

    {/* Move Note / Folder Modal */}
    <div
      x-show="moveModalOpen"
      x-on:click="closeMoveModal()"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      style="display: none;"
    >
      <div
        class="bg-base-100 border border-base-content/15 rounded-xl shadow-2xl max-w-sm w-full p-5 flex flex-col gap-3"
        x-on:click="$event.stopPropagation()"
      >
        <h3 class="font-bold text-base">📦 Element verschieben</h3>
        <div class="text-xs font-mono opacity-70 truncate" x-text="moveSourcePath">
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium opacity-75">Zielordner</label>
          <select
            class="select select-bordered select-sm w-full font-mono text-xs"
            x-model="moveTargetFolder"
          >
            <option value="">/ (Stammverzeichnis)</option>
            <template x-for="folder in availableMoveFolders" x-bind:key="folder">
              <option x-bind:value="folder" x-text="folder"></option>
            </template>
          </select>
        </div>

        <div class="flex justify-end gap-2 mt-1">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            x-on:click="closeMoveModal()"
          >
            Abbrechen
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            x-on:click="confirmMoveItem()"
          >
            Verschieben
          </button>
        </div>
      </div>
    </div>

    {/* NSFW Confirmation Modal */}
    <div
      x-show="nsfwModalOpen"
      x-on:click="closeNsfwModal()"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      style="display: none;"
    >
      <div
        class="bg-base-100 border border-base-content/15 rounded-xl shadow-2xl max-w-sm w-full p-5 flex flex-col gap-3"
        x-on:click="$event.stopPropagation()"
      >
        <div class="flex items-center gap-2 text-base font-bold">
          <span>🔞</span>
          <span>NSFW-Inhalte freischalten?</span>
        </div>
        <p class="text-xs opacity-75 leading-relaxed">
          Notizen und Bilder mit dem Tag <code>nsfw</code> werden für <strong>1 Stunde</strong>{" "}
          sichtbar gemacht. Du kannst sie jederzeit über die Sidebar wieder sperren.
        </p>
        <div class="flex justify-end gap-2 mt-2">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            x-on:click="closeNsfwModal()"
          >
            Abbrechen
          </button>
          <button
            type="button"
            class="btn btn-error btn-sm"
            x-on:click="confirmUnlockNsfw()"
          >
            Freischalten (1h)
          </button>
        </div>
      </div>
    </div>
  </>
);
