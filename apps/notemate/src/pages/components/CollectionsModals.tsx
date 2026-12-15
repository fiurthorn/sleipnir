/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Modale für Sammlungs-Einträge und Sammlungs-Schema-Bearbeitung. */
export const CollectionsModals = () => (
  <>
    {/* Generic Collection Entry Modal */}
    <div
      x-show="collectionEntryModalOpen"
      x-on:click="closeCollectionEntryModal()"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      style="display: none;"
    >
      <div
        class="bg-base-100 border border-base-content/15 rounded-xl shadow-2xl max-w-lg w-full p-5 flex flex-col gap-3 max-h-[90dvh] overflow-y-auto"
        x-on:click="$event.stopPropagation()"
      >
        <h3
          class="font-bold text-base"
          x-text="collectionEditingEntryId ? 'Eintrag bearbeiten' : 'Neuer Eintrag'"
        />

        <div x-show="collectionFormError" class="alert alert-error text-xs py-2" style="display: none;">
          <span x-text="collectionFormError" />
        </div>

        <div class="flex flex-col gap-3">
          <template x-for="field in activeCollectionFields" x-bind:key="field.key">
            <div class="flex flex-col gap-1">
              <label class="text-xs font-medium flex items-center gap-1.5">
                <span x-text="field.label" />
                <span x-show="field.required" class="text-error">*</span>
                <span x-show="field.unit" class="badge badge-ghost badge-xs font-mono" x-text="field.unit" />
                <span
                  class="text-[10px] opacity-50 font-mono ml-auto"
                  x-text="field.type === 'list-of-x' ? ('list-of-' + (field.itemType || 'string')) : field.type"
                />
              </label>

              <input
                x-show="field.type === 'string'"
                type="text"
                class="input input-bordered input-sm w-full"
                x-bind:value="getCollectionFieldValue(field.key)"
                x-on:input="setCollectionFieldValue(field.key, $event.target.value)"
              />
              <input
                x-show="field.type === 'date'"
                type="date"
                class="input input-bordered input-sm w-full font-mono"
                x-bind:value="getCollectionFieldValue(field.key)"
                x-on:input="setCollectionFieldValue(field.key, $event.target.value)"
              />
              <input
                x-show="field.type === 'datetime'"
                type="datetime-local"
                class="input input-bordered input-sm w-full font-mono"
                x-bind:value="getCollectionFieldValue(field.key)"
                x-on:input="setCollectionFieldValue(field.key, $event.target.value)"
              />
              <input
                x-show="field.type === 'number' || field.type === 'currency'"
                type="number"
                step="any"
                class="input input-bordered input-sm w-full font-mono"
                x-bind:value="getCollectionFieldValue(field.key)"
                x-on:input="setCollectionFieldValue(field.key, $event.target.value)"
              />
              <input
                x-show="field.type === 'integer'"
                type="number"
                step="1"
                class="input input-bordered input-sm w-full font-mono"
                x-bind:value="getCollectionFieldValue(field.key)"
                x-on:input="setCollectionFieldValue(field.key, $event.target.value)"
              />
              <textarea
                x-show="field.type === 'list-of-x'"
                rows={2}
                class="textarea textarea-bordered textarea-sm w-full font-mono text-xs"
                placeholder="Werte kommagetrennt oder zeilenweise eingeben..."
                x-bind:value="getCollectionFieldValue(field.key)"
                x-on:input="setCollectionFieldValue(field.key, $event.target.value)"
              />
            </div>
          </template>
        </div>

        <div class="flex justify-end gap-2 mt-2">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            x-on:click="closeCollectionEntryModal()"
          >
            Abbrechen
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            x-on:click="saveCollectionEntry()"
          >
            Speichern
          </button>
        </div>
      </div>
    </div>

    {/* Collection Schema Modal */}
    <div
      x-show="collectionSchemaModalOpen"
      x-on:click="closeCollectionSchemaModal()"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      style="display: none;"
    >
      <div
        class="bg-base-100 border border-base-content/15 rounded-xl shadow-2xl max-w-2xl w-full p-5 flex flex-col gap-3 max-h-[90dvh] overflow-y-auto"
        x-on:click="$event.stopPropagation()"
      >
        <h3
          class="font-bold text-base"
          x-text="collectionSchemaEditMode ? 'Sammlung / Schema bearbeiten' : 'Neue Datensammlung anlegen'"
        />

        <div x-show="collectionFormError" class="alert alert-error text-xs py-2" style="display: none;">
          <span x-text="collectionFormError" />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium">Titel *</label>
            <input
              type="text"
              class="input input-bordered input-sm w-full"
              placeholder="z. B. Zählerstände"
              x-model="collectionSchemaTitle"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium">Beschreibung</label>
            <input
              type="text"
              class="input input-bordered input-sm w-full"
              placeholder="Optional"
              x-model="collectionSchemaDescription"
            />
          </div>
        </div>

        <div class="flex items-center justify-between pt-2 border-t border-base-content/10">
          <span class="text-xs font-semibold uppercase tracking-wider opacity-70">Felder</span>
          <button type="button" class="btn btn-xs btn-outline" x-on:click="addSchemaField()">
            + Feld hinzufügen
          </button>
        </div>

        <div class="flex flex-col gap-2">
          <template x-for="(f, idx) in collectionSchemaFields" x-bind:key="idx">
            <div class="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-center bg-base-200/50 p-2 rounded-lg border border-base-content/10">
              <input
                type="text"
                class="input input-bordered input-xs col-span-1 sm:col-span-3"
                placeholder="Label"
                x-bind:value="f.label"
                x-on:input="updateSchemaField(idx, 'label', $event.target.value)"
              />
              <input
                type="text"
                class="input input-bordered input-xs col-span-1 sm:col-span-2 font-mono"
                placeholder="key"
                x-bind:value="f.key"
                x-on:input="updateSchemaField(idx, 'key', $event.target.value)"
              />
              <select
                class="select select-bordered select-xs col-span-1 sm:col-span-3 font-mono"
                x-bind:value="f.type"
                x-on:change="updateSchemaField(idx, 'type', $event.target.value)"
              >
                <option value="string">string</option>
                <option value="date">date</option>
                <option value="datetime">datetime</option>
                <option value="currency">currency</option>
                <option value="number">number</option>
                <option value="integer">integer</option>
                <option value="list-of-x">list-of-x</option>
              </select>
              <select
                x-show="f.type === 'list-of-x'"
                class="select select-bordered select-xs col-span-1 sm:col-span-2 font-mono"
                x-bind:value="f.itemType || 'string'"
                x-on:change="updateSchemaField(idx, 'itemType', $event.target.value)"
                title="Basistyp für list-of-x"
              >
                <option value="string">string</option>
                <option value="date">date</option>
                <option value="datetime">datetime</option>
                <option value="currency">currency</option>
                <option value="number">number</option>
                <option value="integer">integer</option>
              </select>
              <input
                x-show="f.type !== 'list-of-x'"
                type="text"
                class="input input-bordered input-xs col-span-1 sm:col-span-2 font-mono"
                placeholder="Einheit"
                x-bind:value="f.unit"
                x-on:input="updateSchemaField(idx, 'unit', $event.target.value)"
              />
              <label class="col-span-1 flex items-center justify-start sm:justify-center gap-1 cursor-pointer" title="Pflichtfeld">
                <input
                  type="checkbox"
                  class="checkbox checkbox-xs"
                  x-bind:checked="f.required"
                  x-on:change="updateSchemaField(idx, 'required', $event.target.checked)"
                />
                <span class="text-[10px]">*</span>
              </label>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-square text-error col-span-1"
                x-on:click="removeSchemaField(idx)"
                title="Feld entfernen"
              >
                ✕
              </button>
            </div>
          </template>
        </div>

        <div class="flex justify-end gap-2 mt-2">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            x-on:click="closeCollectionSchemaModal()"
          >
            Abbrechen
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            x-on:click="saveCollectionSchema()"
          >
            Speichern
          </button>
        </div>
      </div>
    </div>
  </>
);
