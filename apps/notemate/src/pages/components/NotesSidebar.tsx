/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Linke Sidebar mit Verzeichnisbaum, Schnellsuche, Tag-Filter und NSFW-Gate. */
export const NotesSidebar = () => (
  <aside
    class="w-full md:w-80 bg-base-200 border-r border-base-content/10 flex-col justify-between z-50 md:z-10 md:relative"
    x-bind:class="appMode !== 'notes' ? 'hidden' : (mobileMenuOpen ? 'fixed inset-y-0 left-0 shadow-2xl flex' : 'hidden md:flex')"
  >
    <div class="p-4 flex flex-col gap-3 flex-1 overflow-hidden">
      {/* Logo & Header */}
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="text-2xl">📝</span>
          <div>
            <h1 class="text-lg font-black text-primary leading-tight">
              Notemate
            </h1>
            <p class="text-[10px] tracking-wider uppercase opacity-60">
              Hierarchical Markdown
            </p>
          </div>
        </div>

        <div class="flex items-center gap-1">
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-square"
            x-on:click="createNewFolder()"
            title="Neuer Ordner im Stammverzeichnis"
          >
            📁+
          </button>
          <button
            type="button"
            class="btn btn-primary btn-xs btn-square"
            x-on:click="createNewNote()"
            title="Neue Notiz im Stammverzeichnis"
          >
            +
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-square md:hidden ml-1 opacity-70 hover:opacity-100"
            x-on:click="mobileMenuOpen = false"
            title="Menü schließen"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Quick Search Input */}
      <div class="relative">
        <input
          type="text"
          placeholder="Notizen durchsuchen..."
          class="input input-bordered input-sm w-full pl-8 text-sm md:text-xs font-sans"
          x-model="searchQuery"
          x-on:input="performSearch()"
          x-on:keydown="onSearchKeydown($event)"
        />
        <span class="absolute left-2.5 top-2 text-xs opacity-50">🔍</span>
        <button
          type="button"
          x-show="searchQuery"
          x-on:click="clearSearch()"
          class="absolute right-2 top-2 text-xs opacity-50 hover:opacity-100"
        >
          ✕
        </button>
      </div>

      {/* Sidebar Tag Filter */}
      <div
        x-show="activeFilterTags.length > 0"
        class="flex flex-col gap-1.5 pb-1 border-b border-base-content/10"
        style="display: none;"
      >
        <div class="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider opacity-60 px-0.5">
          <span>🏷️ Tags</span>
          <button
            type="button"
            x-show="selectedTag"
            x-on:click="clearTagFilter()"
            class="text-primary hover:underline font-mono normal-case"
          >
            Filter zurücksetzen
          </button>
        </div>
        <div class="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-1">
          <template x-for="tagItem in activeFilterTags" x-bind:key="tagItem.tag">
            <button
              type="button"
              x-on:click="toggleTagFilter(tagItem.tag)"
              class="badge badge-sm md:badge-xs cursor-pointer gap-1 transition"
              x-bind:class="selectedTag === tagItem.tag ? (isNsfwTag(tagItem.tag) ? 'badge-error text-error-content' : 'badge-primary') : (isNsfwTag(tagItem.tag) ? 'badge-error badge-outline' : 'badge-ghost border-base-content/15 hover:border-primary/50')"
            >
              <span x-text="tagItem.tag"></span>
              <span class="opacity-60 font-mono text-[9px]" x-text="tagItem.count"></span>
            </button>
          </template>
        </div>
      </div>

      {/* Search Results List (if searching) */}
      <div
        x-show="searchQuery.trim().length > 0"
        class="flex-1 overflow-y-auto space-y-1 pr-1"
      >
        <div class="text-[11px] font-bold uppercase opacity-50 px-1 py-1">
          Suchergebnisse (<span x-text="searchResults.length"></span>)
        </div>

        <template x-for="res in searchResults" x-bind:key="res.path">
          <div
            class="p-2 rounded-lg text-xs hover:bg-base-300 cursor-pointer transition flex flex-col gap-0.5 border border-base-content/5"
            x-bind:class="notePath === res.path ? 'bg-primary/10 border-primary/30' : ''"
            x-on:click="selectSearchResult(res.path)"
          >
            <div class="font-semibold text-primary truncate flex items-center gap-1.5">
              <span>📄</span>
              <span x-text="res.title"></span>
            </div>
            <div
              class="text-[10px] opacity-50 truncate font-mono"
              x-text="res.path"
            >
            </div>
            <div
              class="text-[11px] opacity-75 line-clamp-2 mt-0.5 italic"
              x-text="res.snippet"
            >
            </div>
            <div
              x-show="res.tags && res.tags.length > 0"
              class="flex flex-wrap gap-1 mt-1"
            >
              <template x-for="tag in res.tags" x-bind:key="tag">
                <span
                  class="badge badge-xs"
                  x-bind:class="isNsfwTag(tag) ? 'badge-error text-error-content' : 'badge-ghost border-base-content/15'"
                  x-text="tag"
                >
                </span>
              </template>
            </div>
          </div>
        </template>

        <div
          x-show="searchResults.length === 0"
          class="text-xs opacity-50 text-center py-6"
        >
          Keine Notizen gefunden.
        </div>
      </div>

      {/* Hierarchical Tree View (Default view) */}
      <div
        x-show="!searchQuery.trim()"
        class="flex-1 overflow-y-auto space-y-0.5 pr-1 select-none text-sm md:text-xs"
      >
        <template x-for="item in visibleTreeItems" x-bind:key="item.path">
          <div
            class="group flex items-center justify-between py-2 md:py-1.5 px-2 rounded-md transition cursor-pointer"
            x-bind:class="notePath === item.path ? 'bg-primary text-primary-content font-medium shadow-sm' : 'hover:bg-base-300 text-base-content/85'"
            x-bind:style="'padding-left: ' + (item.depth * 14 + 8) + 'px'"
            x-on:click="selectTreeItem(item)"
          >
            <div class="flex items-center gap-1.5 truncate flex-1 min-w-0">
              {/* Folder Toggle Icon */}
              <template x-if="item.type === 'directory'">
                <span
                  class="text-[10px] opacity-60 w-3 shrink-0 text-center"
                  x-text="isFolderExpanded(item.path) ? '▼' : '▶'"
                >
                </span>
              </template>
              <template x-if="item.type === 'file'">
                <span class="w-3 shrink-0"></span>
              </template>

              {/* Icon */}
              <span
                class="text-xs shrink-0"
                x-text="item.type === 'directory' ? (isFolderExpanded(item.path) ? '📂' : '📁') : '📄'"
              >
              </span>

              {/* Name */}
              <span class="truncate" x-text="item.name"></span>

              {/* NSFW / Tag Hint in Tree */}
              <template x-if="item.type === 'file' && hasNsfwTag(item.tags)">
                <span class="badge badge-error badge-xs text-[9px] font-mono shrink-0">
                  nsfw
                </span>
              </template>
            </div>

            {/* Node Action Buttons */}
            <div class="flex items-center gap-1 shrink-0 ml-1">
              {/* Add note in folder (always visible) */}
              <template x-if="item.type === 'directory'">
                <button
                  type="button"
                  class="opacity-70 md:opacity-0 md:group-hover:opacity-100 hover:text-primary p-0.5 transition"
                  x-on:click="createNewNote(item.path, $event)"
                  title="Notiz in diesem Ordner anlegen"
                >
                  +
                </button>
              </template>

              {/* Edit/Delete Actions (only in Edit/Split mode) */}
              <div
                x-show="viewMode !== 'preview'"
                class="opacity-80 md:opacity-0 md:group-hover:opacity-100 flex items-center gap-1 transition"
              >
                {/* Rename */}
                <button
                  type="button"
                  class="hover:text-primary p-0.5"
                  x-on:click="renameItem(item.path, $event)"
                  title="Umbenennen"
                >
                  ✏️
                </button>

                {/* Move (notes only) */}
                <template x-if="item.type === 'file'">
                  <button
                    type="button"
                    class="hover:text-primary p-0.5"
                    x-on:click="openMoveModal(item.path, $event)"
                    title="Verschieben"
                  >
                    📦
                  </button>
                </template>

                {/* Delete */}
                <button
                  type="button"
                  class="hover:text-error p-0.5"
                  x-on:click="deleteItem(item.path, item.type === 'directory', $event)"
                  title="Löschen"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        </template>

        <div
          x-show="visibleTreeItems.length === 0"
          class="text-xs opacity-50 text-center py-6"
        >
          Noch keine Notizen vorhanden.
        </div>
      </div>
    </div>

    {/* NSFW Gate Status Bar */}
    <div x-show="!nsfwUnlocked && nsfwHiddenCount > 0" style="display: none;">
      <button
        type="button"
        class="w-full px-3 py-1.5 border-t border-base-content/10 bg-base-200/70 hover:bg-base-300/70 text-[11px] text-base-content/70 flex items-center justify-between transition cursor-pointer"
        x-on:click="openNsfwUnlockModal()"
        title="Ausgeblendete NSFW-Inhalte für 1 Stunde freischalten"
      >
        <span>
          🔒 <strong x-text="nsfwHiddenCount"></strong> ausgeblendet
        </span>
        <span class="text-[10px] opacity-60">Freischalten</span>
      </button>
    </div>

    <div
      x-show="nsfwUnlocked"
      class="px-3 py-1.5 border-t border-error/20 bg-error/10 text-[11px] text-error flex items-center justify-between"
      style="display: none;"
    >
      <span>🔓 NSFW aktiv (1h)</span>
      <button
        type="button"
        class="font-mono hover:underline cursor-pointer"
        x-on:click="lockNsfw()"
      >
        Sperren
      </button>
    </div>

    {/* Sidebar Footer */}
    <div class="p-3 border-t border-base-content/10 bg-base-200/50 flex justify-between items-center text-[11px] text-base-content/60 font-mono">
      <span>📁 ./data/notes</span>
      <button
        type="button"
        class="hover:underline"
        x-on:click="refreshTree()"
        title="Dateibaum neu laden"
      >
        ↻ Sync
      </button>
    </div>
  </aside>
);
