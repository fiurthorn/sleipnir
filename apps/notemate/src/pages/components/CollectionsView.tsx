/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Sammlungs- und Tabellenansicht (Daten-Modus). */
export const CollectionsView = () => (
  <div
    x-show="appMode === 'collections'"
    class="flex-1 flex flex-col overflow-hidden bg-base-100"
    style="display: none;"
  >
    {/* Collections Toolbar */}
    <div class="px-3 md:px-6 py-2.5 border-b border-base-content/10 bg-base-200/40 flex flex-wrap items-center gap-2 justify-between">
      <div class="flex flex-wrap items-center gap-2">
        <select
          class="select select-bordered select-xs font-medium"
          x-bind:value="activeCollectionId"
          x-on:change="loadCollection($event.target.value)"
        >
          <option value="" x-show="collectionsList.length === 0">Keine Sammlung vorhanden</option>
          <template x-for="col in collectionsList" x-bind:key="col.id">
            <option
              x-bind:value="col.id"
              x-bind:selected="col.id === activeCollectionId"
              x-text="col.title + ' (' + col.entryCount + ')'"
            />
          </template>
        </select>

        <button
          type="button"
          class="btn btn-ghost btn-xs"
          x-on:click="openCollectionSchemaModal(false)"
          title="Neue Sammlung definieren"
        >
          + Sammlung
        </button>

        <button
          type="button"
          x-show="activeCollectionId"
          class="btn btn-ghost btn-xs"
          x-on:click="openCollectionSchemaModal(true)"
          title="Schema der aktuellen Sammlung bearbeiten"
          style="display: none;"
        >
          ⚙️ Schema
        </button>

        <a
          x-show="activeCollectionId"
          x-bind:href="'./api/collections/' + activeCollectionId + '/csv'"
          class="btn btn-ghost btn-xs"
          title="Als CSV exportieren"
          style="display: none;"
        >
          ⬇ CSV
        </a>
      </div>

      <div class="flex items-center gap-2" x-show="activeCollectionId" style="display: none;">
        <div class="relative">
          <input
            type="text"
            placeholder="Einträge filtern..."
            class="input input-bordered input-xs pl-6 w-40 sm:w-56"
            x-model="collectionQuery"
            x-on:input="loadCollection(activeCollectionId)"
          />
          <span class="absolute left-2 top-1 text-[11px] opacity-50">🔍</span>
        </div>
      </div>
    </div>

    {/* Collections Content: Empty State or Generic Table */}
    <div class="flex-1 overflow-auto p-3 md:p-6">
      <div
        x-show="!activeCollectionId"
        class="max-w-md mx-auto text-center py-16 flex flex-col items-center gap-3"
      >
        <span class="text-4xl">📊</span>
        <h2 class="font-bold text-base">Noch keine Datensammlung angelegt</h2>
        <p class="text-xs text-base-content/70">
          Lege ein generisches Schema (z. B. Stromzähler, Wasser, Wartungen) an oder erstelle Sammlungen direkt über NoteMate MCP.
        </p>
        <button
          type="button"
          class="btn btn-primary btn-sm mt-1"
          x-on:click="openCollectionSchemaModal(false)"
        >
          + Erste Sammlung anlegen
        </button>
      </div>

      <div x-show="activeCollectionId" style="display: none;">
        <p
          x-show="activeCollectionDescription"
          class="text-xs text-base-content/70 mb-3"
          x-text="activeCollectionDescription"
        />

        <div class="overflow-x-auto border border-base-content/10 rounded-xl bg-base-100">
          <table class="table table-sm table-zebra w-full">
            <thead>
              <tr class="bg-base-200/70">
                <template x-for="field in activeCollectionFields" x-bind:key="field.key">
                  <th
                    class="cursor-pointer select-none whitespace-nowrap hover:bg-base-300/60"
                    x-on:click="sortCollectionBy(field.key)"
                  >
                    <div class="flex items-center gap-1">
                      <span x-text="field.label" />
                      <span
                        x-show="field.unit"
                        class="text-[10px] opacity-60 font-normal"
                        x-text="field.unit ? '(' + field.unit + ')' : ''"
                      />
                      <span
                        x-show="collectionSortBy === field.key"
                        class="text-[10px] text-primary"
                        x-text="collectionSortDir === 'asc' ? '▲' : '▼'"
                      />
                    </div>
                  </th>
                </template>
                <th class="text-right w-20">Aktionen</th>
              </tr>
            </thead>
            <tbody>
              <tr x-show="collectionEntries.length === 0">
                <td colspan="99" class="text-center py-8 text-xs opacity-60">
                  Noch keine Einträge vorhanden.
                </td>
              </tr>
              <template x-for="entry in collectionEntries" x-bind:key="entry.id">
                <tr class="hover">
                  <template x-for="field in activeCollectionFields" x-bind:key="field.key">
                    <td class="whitespace-nowrap text-xs font-mono">
                      <span x-text="formatCollectionCell(entry, field)" />
                    </td>
                  </template>
                  <td class="text-right whitespace-nowrap">
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs btn-square"
                      x-on:click="openCollectionEntryModal(entry)"
                      title="Bearbeiten"
                    >
                      ✏️
                    </button>
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs btn-square text-error"
                      x-on:click="deleteCollectionEntry(entry.id)"
                      title="Löschen"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
);
