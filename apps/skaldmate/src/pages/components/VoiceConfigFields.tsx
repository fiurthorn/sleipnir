/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Gemeinsame Stimm- und TTS-Konfigurationsfelder für Charaktere, Personas und Spielleiter. */
export const VoiceConfigFields = ({ form }: { form: string }) => (
  <div class="flex flex-col gap-2 p-2.5 rounded-lg bg-base-100/60 border border-base-content/10">
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <label class="flex flex-col gap-1">
        <span class="label-text text-xs">Geschlecht (Fallback)</span>
        <select class="select select-xs select-bordered w-full" x-model={`${form}.voiceGender`}>
          <option value="">(Automatisch)</option>
          <option value="female">Weiblich</option>
          <option value="male">Männlich</option>
        </select>
      </label>
      <div class="flex flex-col gap-1">
        <span class="label-text text-xs">Stimme (alle Engines)</span>
        <div class="flex items-center gap-1">
          <select
            class="select select-xs select-bordered flex-1 min-w-0"
            x-bind:value={`getVoiceSelectValue(${form})`}
            x-on:change={`setVoiceSelectValue(${form}, $event.target.value)`}
          >
            <option value="">Standard (Browser / Global)</option>
            <optgroup label="Supertonic (Lokal)" x-show="ttsSupertonicVoices.length > 0">
              <template x-for="v in ttsSupertonicVoices" x-bind:key="'vc-st-' + v.id">
                <option
                  x-bind:value="'supertonic:' + v.id"
                  x-bind:selected={`getVoiceSelectValue(${form}) === 'supertonic:' + v.id`}
                  x-text="v.name"
                />
              </template>
            </optgroup>
            <optgroup label="Browser (System)" x-show="availableVoices.length > 0">
              <template x-for="v in availableVoices" x-bind:key="'vc-br-' + v.uri">
                <option
                  x-bind:value="'browser:' + v.uri"
                  x-bind:selected={`getVoiceSelectValue(${form}) === 'browser:' + v.uri`}
                  x-text="v.name + (v.lang ? ' (' + v.lang + ')' : '')"
                />
              </template>
            </optgroup>
          </select>
          <button
            type="button"
            class="btn btn-xs btn-outline shrink-0"
            title="Stimme testen"
            x-on:click={`previewFormVoice(${form})`}
          >
            🔊
          </button>
        </div>
      </div>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
      <label class="flex items-center gap-2">
        <span class="text-[11px] opacity-75 shrink-0 w-11">Tempo</span>
        <input
          type="range"
          min="0.6"
          max="1.5"
          step="0.05"
          class="range range-xs flex-1"
          x-bind:value={`getFormVoiceParam(${form}, 'speed')`}
          x-on:input={`setFormVoiceParam(${form}, 'speed', $event.target.value)`}
        />
        <span class="text-[11px] font-mono w-10 text-right shrink-0" x-text={`formatTtsRate(getFormVoiceParam(${form}, 'speed'))`} />
      </label>
      <label class="flex items-center gap-2">
        <span class="text-[11px] opacity-75 shrink-0 w-11">Höhe</span>
        <input
          type="range"
          min="0.7"
          max="1.4"
          step="0.05"
          class="range range-xs flex-1"
          x-bind:value={`getFormVoiceParam(${form}, 'pitch')`}
          x-on:input={`setFormVoiceParam(${form}, 'pitch', $event.target.value)`}
        />
        <span class="text-[11px] font-mono w-10 text-right shrink-0" x-text={`formatTtsRate(getFormVoiceParam(${form}, 'pitch'))`} />
      </label>
    </div>
  </div>
);
