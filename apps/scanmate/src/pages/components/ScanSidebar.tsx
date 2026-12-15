/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Linke Archiv-Sidebar mit Suche, Status-/Tag-Filtern und Verzeichnisbaum. */
export const ScanSidebar = () => (
  <aside
    class="w-full md:w-80 bg-base-200 border-r border-base-content/10 flex flex-col justify-between z-50 md:z-10 md:relative"
    x-bind:class="mobileMenuOpen ? 'fixed inset-y-0 left-0 shadow-2xl flex' : 'hidden md:flex'"
  >
    <div class="p-4 flex flex-col gap-3 flex-1 overflow-hidden">
      {/* Logo & Header */}
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="text-2xl">📄</span>
          <div>
            <h1 class="text-lg font-black text-primary leading-tight">
              Scanmate
            </h1>
            <p class="text-[10px] tracking-wider uppercase opacity-60">
              Document & Receipt Scanner
            </p>
          </div>
        </div>

        <div class="flex items-center gap-1">
          {/* Close-Button nur Mobile */}
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-square md:hidden opacity-70 hover:opacity-100"
            x-on:click="mobileMenuOpen = false"
            title="Menü schließen"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Schnellsuchleiste */}
      <div class="relative mt-1">
        <input
          type="text"
          placeholder="Dokumente durchsuchen..."
          class="input input-bordered input-sm w-full pl-8 text-sm md:text-xs font-sans"
          x-model="searchQuery"
        />
        <span class="absolute left-2.5 top-2 text-xs opacity-50">🔍</span>
        <button
          type="button"
          x-show="searchQuery"
          x-on:click="searchQuery = ''"
          class="absolute right-2 top-2 text-xs opacity-50 hover:opacity-100"
        >
          ✕
        </button>
      </div>

      {/* Filter: Zu prüfen (Agent-Ablage) */}
      <div
        x-show="unreviewedCount > 0 || onlyUnreviewed"
        class="flex items-center justify-between gap-2 pb-1 border-b border-base-content/10"
        style="display: none;"
      >
        <button
          type="button"
          x-on:click="toggleUnreviewedFilter()"
          class="btn btn-xs w-full justify-between"
          x-bind:class="onlyUnreviewed ? 'btn-warning' : 'btn-ghost border border-warning/40 text-warning'"
        >
          <span>🔍 Zu prüfen</span>
          <span class="badge badge-xs font-mono" x-text="unreviewedCount"></span>
        </button>
      </div>

      {/* Filter: Inaktive / Erledigte Dokumente */}
      <div
        x-show="inactiveCount > 0 || showInactive"
        class="flex items-center justify-between gap-2 pb-1 border-b border-base-content/10"
        style="display: none;"
      >
        <button
          type="button"
          x-on:click="toggleInactiveFilter()"
          class="btn btn-xs w-full justify-between"
          x-bind:class="showInactive ? 'btn-neutral' : 'btn-ghost border border-base-content/20 opacity-75'"
        >
          <span>🗄️ Inaktive zeigen</span>
          <span class="badge badge-xs font-mono" x-text="inactiveCount"></span>
        </button>
      </div>

      {/* Sidebar Tag Filter (wie NoteMate) */}
      <div
        x-show="availableTags.length > 0"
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
          <template x-for="tagItem in availableTags" {...{ ":key": "tagItem.tag" }}>
            <button
              type="button"
              x-on:click="toggleTagFilter(tagItem.tag)"
              class="badge badge-sm md:badge-xs cursor-pointer gap-1 transition"
              x-bind:class="isTagSelected(tagItem.tag) ? 'badge-primary' : 'badge-ghost border-base-content/15 hover:border-primary/50'"
            >
              <span x-text="tagItem.tag"></span>
              <span class="opacity-60 font-mono text-[9px]" x-text="tagItem.count"></span>
            </button>
          </template>
        </div>
      </div>

      {/* Hierarchischer Archiv-Baum (wie NoteMate) */}
      <div
        x-show="expandedFolders.length > 0"
        class="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider opacity-60 px-0.5"
        style="display: none;"
      >
        <span>📁 Ordner</span>
        <button
          type="button"
          x-on:click="collapseAllFolders()"
          class="text-primary hover:underline font-mono normal-case"
          title="Alle Ordner einklappen"
        >
          Alle einklappen
        </button>
      </div>
      <div class="flex-1 overflow-y-auto space-y-0.5 pr-1 select-none text-sm md:text-xs">
        <template x-if="isLoading">
          <div class="text-center py-6 text-xs opacity-60">
            <span class="loading loading-spinner loading-xs text-primary">
            </span>
            <p class="mt-2">Lade Dokumente...</p>
          </div>
        </template>

        <template x-if="!isLoading && visibleTreeItems.length === 0">
          <div class="text-xs opacity-50 text-center py-8">
            Keine Dokumente gefunden.
          </div>
        </template>

        <template
          x-for="item in visibleTreeItems"
          {...{ ":key": "item.treeKey" }}
        >
          <div
            class="group flex items-center justify-between py-2 md:py-1.5 px-2 rounded-md transition cursor-pointer"
            x-bind:class="isTreeItemActive(item) ? 'bg-primary text-primary-content font-medium shadow-sm' : 'hover:bg-base-300 text-base-content/85'"
            x-bind:style="getTreeItemStyle(item)"
            x-on:click="selectTreeItem(item)"
          >
            <div class="flex items-center gap-1.5 truncate flex-1 min-w-0">
              <template x-if="item.type === 'directory'">
                <span
                  class="text-[10px] opacity-60 w-3 text-center"
                  x-text="isTreeDirExpanded(item.path) ? '▼' : '▶'"
                >
                </span>
              </template>
              <template x-if="item.type === 'doc'">
                <span class="w-3"></span>
              </template>

              <span
                class="text-xs shrink-0"
                x-text="item.type === 'directory' ? (isTreeDirExpanded(item.path) ? '📂' : '📁') : '📄'"
              >
              </span>

              <span
                class="truncate"
                x-text="item.type === 'directory' ? item.name : item.doc.title"
              >
              </span>
            </div>

            <template x-if="item.type === 'directory'">
              <button
                type="button"
                {...{ "x-on:click.stop": "renameFolderPrompt(item.path)" }}
                class="opacity-0 group-hover:opacity-100 btn btn-ghost btn-xs px-1 h-5 min-h-0 shrink-0"
                title="Ordner umbenennen / verschieben"
              >
                ✎
              </button>
            </template>

            <template x-if="item.type === 'doc' && item.doc.totalAmount">
              <span
                class="text-[10px] font-mono opacity-75 shrink-0 ml-1"
                x-text="formatAmount(item.doc.totalAmount)"
              >
              </span>
            </template>
          </div>
        </template>
      </div>
    </div>

    {/* Sidebar Footer */}
    <div class="p-3 border-t border-base-content/10 bg-base-200/50 flex justify-between items-center text-[11px] text-base-content/60 font-mono">
      <span>📁 ./data/documents</span>
      <button
        type="button"
        class="hover:underline cursor-pointer"
        x-on:click="loadDocuments(); loadFolders();"
        title="Neu laden"
      >
        ↻ Sync
      </button>
    </div>
  </aside>
);
