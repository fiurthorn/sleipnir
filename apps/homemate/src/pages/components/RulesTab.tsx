/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Wiederverwendbare Ausklapphilfe für Regel-Platzhalter. */
const RulePlaceholderHelp = () => (
  <details class="collapse collapse-arrow bg-base-200/50 border border-base-content/10 rounded-lg text-xs">
    <summary class="collapse-title py-2 min-h-0 text-[11px] font-medium opacity-75">
      Platzhalter-Hilfe für Titel &amp; Meldungstexte
    </summary>
    <div class="collapse-content flex flex-col gap-1.5 text-[11px] opacity-80 pt-0 pb-2.5">
      <div class="flex flex-wrap items-center gap-1">
        <span class="opacity-65 mr-1">Gerät &amp; Ort:</span>
        <code class="badge badge-xs badge-ghost font-mono">{"{{friendlyName}}"}</code>
        <code class="badge badge-xs badge-ghost font-mono">{"{{room}}"}</code>
        <code class="badge badge-xs badge-ghost font-mono">{"{{ieeeAddr}}"}</code>
      </div>
      <div class="flex flex-wrap items-center gap-1">
        <span class="opacity-65 mr-1">Messwerte:</span>
        <code class="badge badge-xs badge-ghost font-mono">{"{{battery}}"}</code>
        <code class="badge badge-xs badge-ghost font-mono">{"{{temperature}}"}</code>
        <code class="badge badge-xs badge-ghost font-mono">{"{{humidity}}"}</code>
        <code class="badge badge-xs badge-ghost font-mono">{"{{occupancy}}"}</code>
        <code class="badge badge-xs badge-ghost font-mono">{"{{illumination}}"}</code>
        <code class="badge badge-xs badge-ghost font-mono">{"{{state}}"}</code>
      </div>
      <div class="opacity-65">
        Beispiel: <code class="font-mono">{"Batterie bei {{friendlyName}} ({{room}}): {{battery}}%"}</code> · Bei{" "}
        <code class="font-mono">Alle Geräte (*)</code> gilt der Cooldown je Gerät.
      </div>
    </div>
  </details>
);

/** Automations-Regeln-Tab mit Multi-Condition-/Multi-Action-Editor und Regelliste. */
export const RulesTab = () => (
  <section
    class="card bg-base-200/80 border border-base-content/10 p-4 flex flex-col gap-4"
    x-show="isTabRules"
    style="display: none;"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <h2 class="font-semibold text-sm uppercase tracking-wider opacity-80">Automations-Regeln</h2>
        <span class="badge badge-sm badge-primary badge-outline" x-show="hasRuleFilter" x-text="ruleFilterLabel" />
        <button type="button" class="btn btn-xs btn-ghost" x-show="hasRuleFilter" x-on:click="clearRuleFilter">
          Alle zeigen
        </button>
      </div>
    </div>

    {/* Multi-Condition & Multi-Action Rule Creator Form */}
    <div class="card bg-base-100 border border-base-content/10 p-4 flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-xs font-semibold uppercase tracking-wider opacity-70" x-text="ruleFormHeading" />
        <div class="join">
          <button type="button" class="btn btn-xs join-item" x-bind:class="logicBtnAnyClass" x-on:click="setLogicAny">
            ODER (any)
          </button>
          <button type="button" class="btn btn-xs join-item" x-bind:class="logicBtnAllClass" x-on:click="setLogicAll">
            UND (all)
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
        <label class="flex flex-col gap-1 sm:col-span-2">
          <span class="text-[11px] opacity-65">Regelname</span>
          <input
            type="text"
            class="input input-sm input-bordered w-full"
            placeholder="z. B. Schlafzimmer Klima"
            x-model="newRuleName"
          />
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-[11px] opacity-65">Auslöser-Gerät</span>
          <select class="select select-sm select-bordered w-full" x-model="newRuleIeee">
            <option value="*">Alle Geräte (*)</option>
            <template x-for="device in devices" x-bind:key="device.ieeeAddr">
              <option x-bind:value="device.ieeeAddr" x-text="deviceOptionLabel(device)" />
            </template>
          </select>
        </label>
      </div>

      {/* Conditions List */}
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-semibold uppercase tracking-wider opacity-65">Wenn Bedingungen erfüllt</span>
          <button type="button" class="btn btn-xs btn-ghost" x-on:click="addRuleCondition">+ Bedingung</button>
        </div>
        <template x-for="cond in newRuleConditions" x-bind:key="cond.key">
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-base-200/60 rounded p-2">
            <select class="select select-xs select-bordered sm:col-span-4" x-model="cond.field">
              <option value="temperature">Temperatur (°C)</option>
              <option value="humidity">Luftfeuchte (%)</option>
              <option value="pressure">Luftdruck (hPa)</option>
              <option value="occupancy">Bewegung (true/false)</option>
              <option value="illumination">Umgebungslicht (dim/bright)</option>
              <option value="state">Schaltzustand (ON/OFF)</option>
              <option value="battery">Batterie (%)</option>
            </select>
            <select class="select select-xs select-bordered sm:col-span-4" x-model="cond.op">
              <option value="gt">&gt; größer als</option>
              <option value="lt">&lt; kleiner als</option>
              <option value="gte">≥ mindestens</option>
              <option value="lte">≤ höchstens</option>
              <option value="eq">= gleich</option>
            </select>
            <input
              type="text"
              class="input input-xs input-bordered font-mono sm:col-span-3"
              placeholder="Wert"
              x-model="cond.value"
            />
            <button
              type="button"
              class="btn btn-xs btn-ghost text-error sm:col-span-1"
              x-show="canRemoveCondition"
              x-on:click="removeRuleCondition(cond)"
            >
              ✕
            </button>
          </div>
        </template>

        <RulePlaceholderHelp />
      </div>

      {/* Actions List */}
      <div class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] font-semibold uppercase tracking-wider opacity-65">Dann Aktionen ausführen</span>
          <div class="flex gap-1.5">
            <button type="button" class="btn btn-xs btn-ghost" x-on:click="addEventmateAction">+ Meldung</button>
            <button type="button" class="btn btn-xs btn-ghost" x-on:click="addZigbeeAction">+ Gerät schalten</button>
          </div>
        </div>
        <template x-for="act in newRuleActions" x-bind:key="act.key">
          <div class="flex flex-col gap-2 bg-base-200/60 rounded p-2">
            <div class="flex items-center justify-between gap-2">
              <span class="badge badge-xs badge-outline font-mono" x-text="actionTypeLabel(act)" />
              <button
                type="button"
                class="btn btn-xs btn-ghost text-error"
                x-show="canRemoveAction"
                x-on:click="removeRuleAction(act)"
              >
                ✕
              </button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2" x-show="isEventmateAction(act)">
              <select class="select select-xs select-bordered" x-model="act.severity">
                <option value="info">Info (nur Liste)</option>
                <option value="info_push">Info (Handy-Push)</option>
                <option value="warning">Warning (nur Liste)</option>
                <option value="error">Error (Handy-Push)</option>
                <option value="critical">Critical (Handy-Push)</option>
              </select>
              <input
                type="text"
                class="input input-xs input-bordered sm:col-span-2"
                placeholder="Titel (optional, z. B. {{room}} Klima)"
                x-model="act.title"
              />
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2" x-show="isZigbeeAction(act)">
              <select class="select select-xs select-bordered" x-model="act.ieee">
                <template x-for="device in devices" x-bind:key="device.ieeeAddr">
                  <option x-bind:value="device.ieeeAddr" x-text="deviceOptionLabel(device)" />
                </template>
              </select>
              <select class="select select-xs select-bordered" x-model="act.state">
                <option value="ON">Einschalten (ON)</option>
                <option value="OFF">Ausschalten (OFF)</option>
                <option value="TOGGLE">Umschalten (TOGGLE)</option>
              </select>
            </div>
          </div>
        </template>

        <RulePlaceholderHelp />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-base-content/5">
        <label class="flex items-center gap-2 text-xs">
          <span class="opacity-70">Cooldown (Minuten):</span>
          <input
            type="number"
            min="0"
            class="input input-xs input-bordered w-20 font-mono"
            x-model="newRuleCooldown"
          />
        </label>
        <div class="flex items-center gap-2">
          <button type="button" class="btn btn-sm btn-ghost" x-show="isEditingRule" x-on:click="cancelEditRule">
            Abbrechen
          </button>
          <button type="button" class="btn btn-sm btn-primary" x-bind:disabled="busy" x-on:click="createRule" x-text="ruleSubmitLabel" />
        </div>
      </div>
    </div>

    <div class="text-sm opacity-60 py-2" x-show="hasNoFilteredRules">
      Keine Regeln für diese Auswahl vorhanden.
    </div>

    <div class="flex flex-col gap-2.5" x-show="hasFilteredRules">
      <template x-for="rule in filteredRules" x-bind:key="rule.id">
        <div class="card bg-base-100 border border-base-content/10 p-3.5 flex flex-col gap-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2 min-w-0">
              <span class="badge badge-xs" x-bind:class="ruleBadgeClass(rule)" x-text="ruleStatusText(rule)" />
              <span class="font-semibold text-sm" x-text="rule.name" />
              <span class="badge badge-xs badge-ghost font-mono opacity-70" x-text="ruleCooldownLabel(rule)" />
            </div>
            <div class="flex gap-1.5 shrink-0">
              <button type="button" class="btn btn-xs btn-ghost" x-on:click="startEditRule(rule)">
                Bearbeiten
              </button>
              <button type="button" class="btn btn-xs btn-outline" x-on:click="toggleRuleEnabled(rule)">
                <span x-text="ruleToggleLabel(rule)" />
              </button>
              <button type="button" class="btn btn-xs btn-ghost text-error" x-on:click="deleteRule(rule)">
                Löschen
              </button>
            </div>
          </div>

          {/* Wenn -> Dann Flow */}
          <div class="flex flex-wrap items-center gap-2 text-xs bg-base-200/70 rounded-lg px-3 py-2">
            <span class="badge badge-xs badge-ghost font-mono uppercase">Wenn</span>
            <span class="font-medium" x-text="ruleTargetLabel(rule)" />
            <span class="opacity-40">·</span>
            <span class="font-mono" x-text="ruleConditionLabel(rule)" />
            <span class="opacity-50 font-bold">→</span>
            <span class="badge badge-xs badge-primary badge-outline font-mono uppercase">Dann</span>
            <span class="font-medium" x-text="ruleActionLabel(rule)" />
          </div>
        </div>
      </template>
    </div>
  </section>
);
