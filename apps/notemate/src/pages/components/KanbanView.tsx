/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Kanban-Board-Ansicht mit Board-Auswahl, Suche, Tag-Filtern und Spalten-Grid. */
export const KanbanView = () => (
  <div
    x-show="appMode === 'kanban'"
    class="flex-1 flex flex-col overflow-hidden bg-base-100"
    style="display: none;"
  >
    {/* Kanban Toolbar: Board Select, Search, Tags, NSFW */}
    <div class="px-3 md:px-6 py-2.5 border-b border-base-content/10 bg-base-200/40 flex flex-wrap items-center gap-2 justify-between">
      <div class="flex flex-wrap items-center gap-2">
        <select
          class="select select-bordered select-xs font-medium"
          x-bind:value="activeKanbanBoardId"
          x-on:change="loadKanbanBoard($event.target.value)"
        >
          <template x-for="b in kanbanBoards" x-bind:key="b.id">
            <option
              x-bind:value="b.id"
              x-bind:selected="b.id === activeKanbanBoardId"
              x-text="b.title + ' (' + b.cardCount + ')'"
            >
            </option>
          </template>
        </select>

        <button
          type="button"
          class="btn btn-ghost btn-xs"
          x-on:click="createKanbanBoard()"
          title="Neues Kanban-Board anlegen"
        >
          + Board
        </button>

        {/* Search */}
        <div class="relative">
          <input
            type="text"
            placeholder="Karten filtern..."
            class="input input-bordered input-xs pl-6 w-40 sm:w-52"
            x-model="kanbanQuery"
            x-on:input="loadKanbanBoard(activeKanbanBoardId)"
          />
          <span class="absolute left-2 top-1 text-[11px] opacity-50">
            🔍
          </span>
          <button
            type="button"
            x-show="kanbanQuery"
            x-on:click="kanbanQuery = ''; loadKanbanBoard(activeKanbanBoardId)"
            class="absolute right-1.5 top-0.5 text-[11px] opacity-50 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Tag Filters + NSFW Status */}
      <div class="flex flex-wrap items-center gap-1.5">
        <template x-for="t in kanbanBoardTags" x-bind:key="t">
          <button
            type="button"
            class="badge badge-xs cursor-pointer transition"
            x-bind:class="kanbanTagFilter.toLowerCase() === t.toLowerCase() ? (isNsfwTag(t) ? 'badge-error text-error-content' : 'badge-primary') : (isNsfwTag(t) ? 'badge-error badge-outline' : 'badge-ghost border-base-content/20')"
            x-on:click="toggleKanbanTagFilter(t)"
            x-text="t"
          >
          </button>
        </template>

        <button
          type="button"
          x-show="!nsfwUnlocked && kanbanHiddenCount > 0"
          class="badge badge-xs badge-ghost border-base-content/20 cursor-pointer gap-1"
          x-on:click="openNsfwUnlockModal()"
          style="display: none;"
        >
          🔒 <span x-text="kanbanHiddenCount"></span> ausgeblendet
        </button>

        <button
          type="button"
          x-show="nsfwUnlocked"
          class="badge badge-xs badge-error badge-outline cursor-pointer gap-1"
          x-on:click="lockNsfw()"
          style="display: none;"
        >
          🔓 NSFW (Sperren)
        </button>
      </div>
    </div>

    {/* Mobile Column Tabs */}
    <div class="flex lg:hidden border-b border-base-content/10 bg-base-200/30 overflow-x-auto px-2 py-1.5 gap-1 shrink-0">
      <template x-for="col in kanbanColumns" x-bind:key="col">
        <button
          type="button"
          class="btn btn-xs whitespace-nowrap gap-1"
          x-bind:class="activeKanbanColumn === col ? 'btn-primary' : 'btn-ghost'"
          x-on:click="activeKanbanColumn = col"
        >
          <span x-text="col"></span>
          <span
            class="badge badge-xs font-mono opacity-80"
            x-text="getKanbanColumnCards(col).length"
          >
          </span>
        </button>
      </template>
    </div>

    {/* Columns Grid */}
    <div class="flex-1 grid grid-cols-1 lg:grid-flow-col lg:auto-cols-fr gap-3 p-3 md:p-4 overflow-hidden">
      <template x-for="col in kanbanColumns" x-bind:key="col">
        <section
          class="flex-col bg-base-200/60 border border-base-content/10 rounded-xl overflow-hidden min-h-0 transition"
          x-bind:class="(activeKanbanColumn === col ? 'flex' : 'hidden lg:flex') + (dragOverColumn === col ? ' ring-2 ring-primary bg-primary/5' : '')"
          x-on:dragover="handleKanbanDragOver(col, $event)"
          x-on:dragleave="handleKanbanDragLeave(col)"
          x-on:drop="handleKanbanDrop(col, $event)"
        >
          {/* Column Header */}
          <div class="px-3 py-2.5 border-b border-base-content/10 flex items-center justify-between bg-base-200/80 shrink-0">
            <div class="flex items-center gap-2 min-w-0">
              <h2
                class="font-bold text-xs uppercase tracking-wider truncate"
                x-text="col"
              >
              </h2>
              <span
                class="badge badge-xs badge-ghost font-mono"
                x-text="getKanbanColumnCards(col).length"
              >
              </span>
            </div>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-square"
              x-on:click="openKanbanCardModal(null, col)"
              title="Karte in dieser Spalte anlegen"
            >
              +
            </button>
          </div>

          {/* Cards List */}
          <div class="flex-1 overflow-y-auto p-2.5 space-y-2.5">
            <template
              x-for="card in getKanbanColumnCards(col)"
              x-bind:key="card.id"
            >
              <article
                draggable="true"
                x-on:dragstart="handleKanbanDragStart(card, $event)"
                x-on:dragend="handleKanbanDragEnd()"
                class="bg-base-100 border rounded-lg p-3 shadow-xs transition flex flex-col gap-2 cursor-grab active:cursor-grabbing"
                x-bind:class="isKanbanCardOverdue(card) ? 'border-error ring-1 ring-error/40' : 'border-base-content/10 hover:border-primary/40'"
              >
                <div class="flex items-start justify-between gap-2">
                  <h3
                    class="font-semibold text-sm leading-snug"
                    x-text="card.title"
                  >
                  </h3>
                  <div class="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs btn-square opacity-60 hover:opacity-100"
                      x-on:click="openKanbanCardModal(card)"
                      title="Bearbeiten"
                    >
                      ✏️
                    </button>
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs btn-square opacity-60 hover:text-error hover:opacity-100"
                      x-on:click="deleteKanbanCard(card.id)"
                      title="Löschen"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Markdown Description */}
                <div
                  x-show="card.description"
                  class="prose prose-sm sm:prose-xs max-w-none text-sm sm:text-xs opacity-80 break-words [&_a]:text-primary [&_a]:underline"
                  x-html="renderKanbanMarkdown(card.description)"
                  x-on:click="handleKanbanBodyClick($event, card)"
                >
                </div>

                {/* Tags */}
                <div
                  x-show="card.tags && card.tags.length > 0"
                  class="flex flex-wrap gap-1"
                >
                  <template x-for="tag in card.tags" x-bind:key="tag">
                    <span
                      class="badge badge-xs"
                      x-bind:class="isNsfwTag(tag) ? 'badge-error text-error-content' : 'badge-ghost border-base-content/15'"
                      x-text="tag"
                    >
                    </span>
                  </template>
                </div>

                {/* Footer: Card ID, Due Date & Mobile Quick-Move */}
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-base-content/5">
                  <div class="flex items-center gap-1.5 min-w-0 shrink-0">
                    <span
                      class="text-[10px] font-mono opacity-40 shrink-0"
                      x-text="card.id"
                    >
                    </span>
                    <span
                      x-show="card.dueDate"
                      class="badge badge-xs font-mono gap-1 whitespace-nowrap shrink-0"
                      x-bind:class="isKanbanCardOverdue(card) ? 'badge-error text-error-content' : 'badge-ghost border-base-content/15'"
                      x-bind:title="kanbanRecurrenceLabel(card.recurrence)"
                      x-text="'📅 ' + card.dueDate + (card.recurrence ? ' 🔁' : '')"
                    >
                    </span>
                  </div>
                  <select
                    class="select select-bordered select-sm md:select-xs text-xs h-7 min-h-0 w-auto max-w-[11rem] shrink-0 lg:hidden"
                    x-bind:value="card.column"
                    x-on:change="moveKanbanCard(card.id, $event.target.value)"
                    title="In Liste verschieben"
                  >
                    <template
                      x-for="targetCol in kanbanColumns"
                      x-bind:key="targetCol"
                    >
                      <option
                        x-bind:value="targetCol"
                        x-bind:selected="targetCol === card.column"
                        x-text="'→ ' + targetCol"
                      >
                      </option>
                    </template>
                  </select>
                </div>
              </article>
            </template>

            <div
              x-show="getKanbanColumnCards(col).length === 0"
              class="text-[11px] opacity-40 text-center py-8 border border-dashed border-base-content/15 rounded-lg"
            >
              Keine Karten
            </div>
          </div>
        </section>
      </template>
    </div>
  </div>
);
