/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Einstellungs-Modal für Spielleiter-Defaults, TTS/Stimmen, Bildgenerierung und Speicher. */
export const SkaldSettingsModal = () => (
  <div
    x-show="showSettingsModal"
    x-on:click="if ($event.target === $event.currentTarget) closeSettingsModal()"
    class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto"
    style="display: none;"
  >
    <div class="card bg-base-200 border border-base-content/15 max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl">
      <div class="card-body gap-4 overflow-y-auto min-h-0">
        <div class="flex justify-between items-center border-b border-base-content/10 pb-2">
          <h3 class="font-bold text-base">🛠 Einstellungen</h3>
          <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeSettingsModal">✕</button>
        </div>

        <div class="flex flex-col gap-2">
          <span class="label-text text-xs font-semibold">Chat-Schriftgröße</span>
          <div class="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              class="btn btn-xs"
              x-bind:class="chatFontSize === 'small' ? 'btn-primary' : 'btn-outline'"
              x-on:click="setChatFontSize('small')"
            >
              Klein
            </button>
            <button
              type="button"
              class="btn btn-xs"
              x-bind:class="chatFontSize === 'normal' ? 'btn-primary' : 'btn-outline'"
              x-on:click="setChatFontSize('normal')"
            >
              Normal
            </button>
            <button
              type="button"
              class="btn btn-xs"
              x-bind:class="chatFontSize === 'large' ? 'btn-primary' : 'btn-outline'"
              x-on:click="setChatFontSize('large')"
            >
              Groß
            </button>
            <button
              type="button"
              class="btn btn-xs"
              x-bind:class="chatFontSize === 'xlarge' ? 'btn-primary' : 'btn-outline'"
              x-on:click="setChatFontSize('xlarge')"
            >
              Sehr groß
            </button>
          </div>
          <div class="p-3 rounded-lg bg-base-100 border border-base-content/10 mt-1">
            <p class="opacity-60 text-[10px] mb-1">Vorschau:</p>
            <p x-bind:class="chatFontSizeClass">
              Der Regen prasselt leise gegen die Scheibe, während ihr die nächsten Schritte besprecht.
            </p>
          </div>
        </div>

        <div class="flex flex-col gap-2 border-t border-base-content/10 pt-3">
          <div class="flex items-center justify-between gap-2">
            <span class="label-text text-xs font-semibold">Sprachausgabe (TTS-Stimmen)</span>
            <div class="flex items-center gap-1">
              <span
                x-show="ttsEngine === 'supertonic'"
                class="badge badge-xs"
                x-bind:class="ttsSupertonicAvailable ? 'badge-success' : 'badge-warning'"
                x-text="ttsSupertonicAvailable ? '✓ Supertonic lokal aktiv' : '○ Supertonic offline'"
                style="display: none;"
              />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              class="btn btn-xs"
              x-bind:class="ttsEngine === 'browser' ? 'btn-primary' : 'btn-outline'"
              x-on:click="setTtsEngine('browser')"
            >
              Browser
            </button>
            <button
              type="button"
              class="btn btn-xs"
              x-bind:class="ttsEngine === 'supertonic' ? 'btn-primary' : 'btn-outline'"
              x-on:click="setTtsEngine('supertonic')"
            >
              Supertonic
            </button>
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-[11px] opacity-75">Weibliche Stimme</span>
            <div class="flex items-center gap-1.5">
              <select
                x-show="ttsEngine === 'browser'"
                class="select select-xs select-bordered flex-1 min-w-0"
                x-bind:value="ttsVoiceFemale"
                x-on:change="setTtsVoice('female', $event.target.value)"
              >
                <option value="" x-bind:selected="!ttsVoiceFemale">Automatisch (Deutsch)</option>
                <template x-for="v in availableVoices" x-bind:key="'f-' + v.uri">
                  <option
                    x-bind:value="v.uri"
                    x-bind:selected="v.uri === ttsVoiceFemale"
                    x-text="v.name + (v.lang ? ' (' + v.lang + ')' : '')"
                  />
                </template>
              </select>
              <select
                x-show="ttsEngine === 'supertonic'"
                class="select select-xs select-bordered flex-1 min-w-0"
                x-bind:value="ttsSupertonicFemale"
                x-on:change="setSupertonicVoice('female', $event.target.value)"
                style="display: none;"
              >
                <template x-for="v in ttsSupertonicVoices" x-bind:key="'st-f-' + v.id">
                  <option x-bind:value="v.id" x-bind:selected="v.id === ttsSupertonicFemale" x-text="v.name" />
                </template>
              </select>
              <button type="button" class="btn btn-xs btn-outline shrink-0" x-on:click="previewTtsVoice('female')">
                🔊 Hörprobe
              </button>
            </div>
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-[11px] opacity-75">Männliche Stimme</span>
            <div class="flex items-center gap-1.5">
              <select
                x-show="ttsEngine === 'browser'"
                class="select select-xs select-bordered flex-1 min-w-0"
                x-bind:value="ttsVoiceMale"
                x-on:change="setTtsVoice('male', $event.target.value)"
              >
                <option value="" x-bind:selected="!ttsVoiceMale">Automatisch (Deutsch)</option>
                <template x-for="v in availableVoices" x-bind:key="'m-' + v.uri">
                  <option
                    x-bind:value="v.uri"
                    x-bind:selected="v.uri === ttsVoiceMale"
                    x-text="v.name + (v.lang ? ' (' + v.lang + ')' : '')"
                  />
                </template>
              </select>
              <select
                x-show="ttsEngine === 'supertonic'"
                class="select select-xs select-bordered flex-1 min-w-0"
                x-bind:value="ttsSupertonicMale"
                x-on:change="setSupertonicVoice('male', $event.target.value)"
                style="display: none;"
              >
                <template x-for="v in ttsSupertonicVoices" x-bind:key="'st-m-' + v.id">
                  <option x-bind:value="v.id" x-bind:selected="v.id === ttsSupertonicMale" x-text="v.name" />
                </template>
              </select>
              <button type="button" class="btn btn-xs btn-outline shrink-0" x-on:click="previewTtsVoice('male')">
                🔊 Hörprobe
              </button>
            </div>
          </div>
          <div class="flex items-center gap-2 pt-1">
            <span class="text-[11px] opacity-75 shrink-0">Tempo</span>
            <input
              type="range"
              min="0.8"
              max="1.3"
              step="0.05"
              class="range range-xs flex-1"
              x-bind:value="ttsRate"
              x-on:input="setTtsRate($event.target.value)"
            />
            <span class="text-[11px] font-mono w-10 text-right" x-text="formatTtsRate(ttsRate)" />
          </div>

          <details class="collapse collapse-arrow border border-base-content/10 bg-base-200/40 rounded-lg mt-1">
            <summary class="collapse-title text-xs font-semibold py-2 min-h-0">
              Aussprache-Lexikon (IPA / Respelling)
            </summary>
            <div class="collapse-content flex flex-col gap-2 pt-1">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="join">
                  <button
                    type="button"
                    class="btn btn-xs join-item"
                    x-bind:class="pronunciationScope === 'global' ? 'btn-primary' : 'btn-outline'"
                    x-on:click="pronunciationScope = 'global'; loadPronunciationEntries()"
                  >
                    Global
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs join-item"
                    x-bind:disabled="!activeSession || !activeSession.id"
                    x-bind:class="pronunciationScope === 'session' ? 'btn-primary' : 'btn-outline'"
                    x-on:click="pronunciationScope = 'session'; loadPronunciationEntries()"
                  >
                    Aktuelles Buch
                  </button>
                </div>
                <div class="flex items-center gap-1.5">
                  <button type="button" class="btn btn-xs btn-outline" x-on:click="addPronunciationEntry()">
                    + Begriff
                  </button>
                  <button type="button" class="btn btn-xs btn-primary" x-on:click="savePronunciationEntries()">
                    Speichern
                  </button>
                </div>
              </div>
              <p x-show="pronunciationStatus" class="text-[11px] text-info" x-text="pronunciationStatus" style="display: none;" />
              <div class="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                <template x-for="entry in pronunciationEntries" x-bind:key="entry.id">
                  <div class="flex flex-col gap-1 p-2 rounded border border-base-content/10 bg-base-100/70">
                    <div class="grid grid-cols-12 gap-1 items-center">
                      <input
                        type="text"
                        placeholder="Begriff"
                        class="input input-xs input-bordered col-span-4"
                        x-model="entry.term"
                      />
                      <input
                        type="text"
                        placeholder="IPA (z. B. ˈskalt)"
                        class="input input-xs input-bordered col-span-4 font-mono"
                        x-model="entry.ipa"
                        x-on:blur="validatePronunciationEntry(entry)"
                      />
                      <input
                        type="text"
                        placeholder="Respelling"
                        class="input input-xs input-bordered col-span-4"
                        x-model="entry.respelling"
                      />
                    </div>
                    <div class="flex items-center justify-between gap-1 text-[10px]">
                      <div class="flex items-center gap-2">
                        <select class="select select-xs select-bordered h-6 min-h-0" x-model="entry.language">
                          <option value="de">de</option>
                          <option value="en">en</option>
                        </select>
                        <label class="flex items-center gap-1 cursor-pointer">
                          <input type="checkbox" class="checkbox checkbox-xs" x-model="entry.caseSensitive" />
                          <span>Groß/Klein</span>
                        </label>
                      </div>
                      <div class="flex items-center gap-1">
                        <button
                          type="button"
                          class="btn btn-xs btn-ghost px-1.5"
                          title="IPA über Wiktionary nachschlagen"
                          x-on:click="lookupPronunciationIpa(entry)"
                        >
                          🔍 IPA
                        </button>
                        <button
                          type="button"
                          class="btn btn-xs btn-ghost px-1.5"
                          title="Mit aktiver Engine vorhören"
                          x-on:click="previewPronunciationEntry(entry)"
                        >
                          🔊
                        </button>
                        <button
                          type="button"
                          class="btn btn-xs btn-ghost text-error px-1.5"
                          title="Eintrag entfernen"
                          x-on:click="removePronunciationEntry(entry.id)"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    <p
                      x-show="pronunciationValidation[entry.id] && !pronunciationValidation[entry.id].valid"
                      class="text-[10px] text-warning font-mono"
                      x-text="'Unbekannte Phoneme: ' + (pronunciationValidation[entry.id] && pronunciationValidation[entry.id].unknownPhonemes ? pronunciationValidation[entry.id].unknownPhonemes.join(', ') : '')"
                      style="display: none;"
                    />
                  </div>
                </template>
                <p x-show="pronunciationEntries.length === 0" class="text-[11px] opacity-60 py-1">
                  Noch keine Einträge in diesem Scope.
                </p>
              </div>
            </div>
          </details>
          <label class="flex items-center gap-2 pt-1 cursor-pointer">
            <input
              type="checkbox"
              class="checkbox checkbox-xs checkbox-primary"
              x-bind:checked="ttsStopOnHide"
              x-on:change="setTtsStopOnHide($event.target.checked)"
            />
            <span class="text-[11px] opacity-80">Bei Display-Aus / App-Wechsel automatisch stoppen</span>
          </label>
          <div class="flex justify-end pt-1">
            <button
              type="button"
              class="btn btn-xs btn-ghost border border-base-content/15"
              x-on:click="resetTtsAudioOutput"
              title="Bindet die Audio-Ausgabe neu an das aktuelle Standard-Gerät (z. B. Bluetooth/Auto)"
            >
              🔄 Audio-Ausgang neu binden
            </button>
          </div>
        </div>

        <div x-show="error" class="alert alert-error py-1.5 px-2.5 text-xs" style="display: none;">
          <span x-text="error" />
        </div>

        <div class="card-actions justify-end pt-1">
          <button type="button" class="btn btn-xs btn-primary" x-on:click="closeSettingsModal">Fertig</button>
        </div>
      </div>
    </div>
  </div>
);
