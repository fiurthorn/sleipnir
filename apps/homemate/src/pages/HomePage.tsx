/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { LOGO_WORDMARK, LOGO_WORDMARK_LIGHT, MateSwitcher, ThemeToggle } from "@sleipnir/core";

export const HomePage = () => {
  return (
    <div class="flex flex-col min-h-dvh">
      <MateSwitcher current="home" />

      <div x-data="homemate" class="max-w-5xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-4 flex-1">
        {/* Top Header */}
        <header class="flex flex-wrap justify-between items-center gap-3 pb-1">
          <div class="flex items-center gap-2.5">
            <img
              src={LOGO_WORDMARK}
              alt="fiurthorn"
              class="h-7 sm:h-8 w-auto"
              x-show="isDark"
              style="display: none;"
            />
            <img
              src={LOGO_WORDMARK_LIGHT}
              alt="fiurthorn"
              class="h-7 sm:h-8 w-auto"
              x-show="isLight"
            />
            <span class="badge badge-primary badge-outline font-mono text-xs">Homemate</span>
            <span
              class="badge badge-xs font-mono"
              x-bind:class="sseBadgeClass"
              x-text="sseLabel"
            />
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="btn btn-xs sm:btn-sm"
              x-bind:class="permitJoinBtnClass"
              x-bind:disabled="permitJoinDisabled"
              x-on:click="togglePermitJoin"
            >
              <span x-text="permitJoinLabel" />
            </button>
            <button
              type="button"
              class="btn btn-xs sm:btn-sm btn-ghost"
              x-on:click="refresh"
            >
              Aktualisieren
            </button>
            <ThemeToggle />
          </div>
        </header>

        {/* Compact System Status Strip */}
        <section class="bg-base-200/80 border border-base-content/10 rounded-xl px-3.5 py-2.5 flex flex-col gap-2">
          <div class="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs">
            <div class="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              {/* Zigbee Hub */}
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full shrink-0" x-bind:class="zigbeeDotClass" />
                <span class="font-medium opacity-70">Zigbee</span>
                <span class="font-semibold" x-text="zigbeeStatusLabel" />
                <span class="font-mono text-[11px] opacity-50 hidden sm:inline" x-text="zigbeeAddress" />
              </div>

              {/* InfluxDB */}
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full shrink-0" x-bind:class="influxDotClass" />
                <span class="font-medium opacity-70">InfluxDB</span>
                <span class="font-semibold" x-text="influxStatusLabel" />
                <span class="font-mono text-[11px] opacity-50 hidden md:inline" x-text="influxWrittenLabel" />
              </div>

              {/* Matter Bridge */}
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full shrink-0" x-bind:class="matterDotClass" />
                <span class="font-medium opacity-70">Matter</span>
                <span class="font-semibold" x-text="matterStatusLabel" />
                <span class="font-mono text-[11px] opacity-50 hidden lg:inline" x-text="matterPortLabel" />
                <button
                  type="button"
                  class="btn btn-xs btn-outline h-6 min-h-0 px-2"
                  x-show="hasMatterQr"
                  x-on:click="toggleMatterQr"
                  style="display: none;"
                >
                  QR / Code
                </button>
              </div>
            </div>

            {/* Device Count */}
            <div class="flex items-center gap-1.5 font-mono text-xs opacity-75 ml-auto">
              <span class="badge badge-sm badge-ghost font-mono" x-text="devicesCountLabel" />
            </div>
          </div>

          <div
            class="text-xs text-error font-mono break-all border-t border-error/20 pt-1.5"
            x-show="hasSystemError"
            x-text="systemErrorText"
            style="display: none;"
          />
        </section>

        {/* Main Navigation Tabs */}
        <div class="flex items-center justify-between gap-2 max-w-full overflow-x-auto">
          <div role="tablist" class="tabs tabs-boxed bg-base-200 p-1 w-fit flex-nowrap shrink-0">
            <button
              type="button"
              role="tab"
              class="tab tab-sm whitespace-nowrap"
              x-bind:class="tabDevicesClass"
              x-on:click="setTabDevices"
            >
              Geräte
            </button>
            <button
              type="button"
              role="tab"
              class="tab tab-sm whitespace-nowrap"
              x-bind:class="tabClimateClass"
              x-on:click="setTabClimate"
            >
              Hausklima
            </button>
            <button
              type="button"
              role="tab"
              class="tab tab-sm whitespace-nowrap"
              x-bind:class="tabRulesClass"
              x-on:click="setTabRules"
              x-text="rulesTabLabel"
            />
            <button
              type="button"
              role="tab"
              class="tab tab-sm whitespace-nowrap"
              x-bind:class="tabEventsClass"
              x-on:click="setTabEvents"
              x-text="eventsTabLabel"
            />
          </div>
        </div>

        {/* Tab: Hausklima (Multi-Sensor-Übersichtsdiagramm) */}
        <section class="flex flex-col gap-3" x-show="isTabClimate" style="display: none;">
          {/* Hausklimaindex Summary */}
          <div class="card bg-base-100 border border-base-content/10 shadow-sm p-4 flex flex-col gap-3" x-show="hasClimateIndex">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-semibold uppercase tracking-wider opacity-75">Hausklimaindex (Live)</span>
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="badge badge-xs badge-ghost font-mono" x-text="climateMinSpreadLabel" />
                <span class="badge badge-sm font-semibold" x-bind:class="climateIndexBadgeClass" x-text="climateIndexStatusLabel" />
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2 flex flex-col gap-0.5">
                <span class="text-[11px] uppercase tracking-wider opacity-60">Ø Temperatur</span>
                <span class="text-xl font-bold font-mono tabular-nums text-warning" x-text="climateAvgTempLabel" />
              </div>
              <div class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2 flex flex-col gap-0.5">
                <span class="text-[11px] uppercase tracking-wider opacity-60">Ø Luftfeuchte</span>
                <span class="text-xl font-bold font-mono tabular-nums text-info" x-text="climateAvgHumLabel" />
              </div>
              <div class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2 flex flex-col gap-0.5">
                <span class="text-[11px] uppercase tracking-wider opacity-60">Ø Taupunkt</span>
                <span class="text-xl font-bold font-mono tabular-nums text-success" x-text="climateAvgDewPointLabel" />
              </div>
            </div>
            <div class="text-xs opacity-70 font-mono" x-show="climateVentTipLabel" x-text="climateVentTipLabel" />
          </div>

          <div class="card bg-base-100 border border-base-content/10 shadow-sm p-4 flex flex-col gap-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <h2 class="text-sm font-semibold uppercase tracking-wider opacity-80" x-text="climateHeadingLabel" />
                <span class="badge badge-xs badge-primary badge-outline font-mono" x-show="hasClimateHover" x-text="climateHoverTimeLabel" />
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <div class="join">
                  <button type="button" class="btn btn-xs join-item" x-bind:class="climateFieldBtnClassTemp" x-on:click="setClimateFieldTemp">
                    Temp
                  </button>
                  <button type="button" class="btn btn-xs join-item" x-bind:class="climateFieldBtnClassHum" x-on:click="setClimateFieldHum">
                    Feuchte
                  </button>
                  <button type="button" class="btn btn-xs join-item" x-bind:class="climateFieldBtnClassDew" x-on:click="setClimateFieldDew">
                    Taupunkt
                  </button>
                </div>
                <div class="join">
                  <button type="button" class="btn btn-xs join-item" x-bind:class="climateRangeBtnClass1h" x-on:click="setClimateRange1h">
                    1h
                  </button>
                  <button type="button" class="btn btn-xs join-item" x-bind:class="climateRangeBtnClass6h" x-on:click="setClimateRange6h">
                    6h
                  </button>
                  <button type="button" class="btn btn-xs join-item" x-bind:class="climateRangeBtnClass24h" x-on:click="setClimateRange24h">
                    24h
                  </button>
                  <button type="button" class="btn btn-xs join-item" x-bind:class="climateRangeBtnClass7d" x-on:click="setClimateRange7d">
                    7d
                  </button>
                </div>
              </div>
            </div>

            <div class="w-full bg-base-200/50 rounded-lg p-3 flex flex-col gap-1.5 border border-base-content/5">
              <span class="text-xs opacity-50 text-center py-20" x-show="hasNoClimateSeries">
                Noch keine Verlaufsdaten aus InfluxDB vorhanden.
              </span>
              <div class="flex h-52 min-w-0 gap-2" x-show="hasClimateSeries">
                <div class="w-10 shrink-0 flex flex-col justify-between text-right text-[10px] font-mono opacity-55 py-1">
                  <span x-text="climateAxisMaxLabel" />
                  <span x-text="climateAxisMidLabel" />
                  <span x-text="climateAxisMinLabel" />
                </div>
                <svg
                  viewBox="0 0 640 200"
                  preserveAspectRatio="none"
                  class="w-full min-w-0 flex-1 h-52 overflow-visible cursor-crosshair touch-pan-y"
                  x-on:pointerdown="onClimateChartMove"
                  x-on:pointermove="onClimateChartMove"
                  x-on:mouseleave="clearClimateChartHover"
                  x-on:pointercancel="clearClimateChartHover"
                >
                  <line x1="0" y1="50" x2="640" y2="50" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                  <line x1="0" y1="100" x2="640" y2="100" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                  <line x1="0" y1="150" x2="640" y2="150" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                  {Array.from(
                    { length: 12 },
                    (_, idx) => (
                      <g key={idx} x-show={`hasClimateSlot(${idx})`} x-bind:opacity={`climateSlotOpacity(${idx})`}>
                        <path
                          x-bind:d={`climateSlotPath(${idx})`}
                          x-bind:stroke={`climateSlotColor(${idx})`}
                          x-bind:stroke-width={`climateSlotStrokeWidth(${idx})`}
                          fill="none"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                        <circle
                          x-bind:cx={`climateSlotLastX(${idx})`}
                          x-bind:cy={`climateSlotLastY(${idx})`}
                          x-bind:r={`climateSlotRadius(${idx})`}
                          x-bind:fill={`climateSlotColor(${idx})`}
                        />
                      </g>
                    ),
                  )}
                  <line
                    x-show="hasClimateHover"
                    x-bind:x1="climateHoverLineX"
                    x-bind:x2="climateHoverLineX"
                    y1="0"
                    y2="200"
                    stroke="currentColor"
                    stroke-opacity="0.4"
                    stroke-dasharray="2 2"
                  />
                </svg>
              </div>
              <div class="flex justify-between pl-12 text-[10px] font-mono opacity-50 pt-1" x-show="hasVisibleClimateLines">
                <span x-text="climateXStartLabel" />
                <span x-text="climateXMidLabel" />
                <span x-text="climateXEndLabel" />
              </div>
            </div>

            {/* Interactive Room Legend */}
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2" x-show="hasClimateSeries">
              <template x-for="line in climateLines" x-bind:key="line.ieeeAddr">
                <button
                  type="button"
                  class="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-all hover:border-base-content/30"
                  x-bind:class="line.itemClass"
                  x-on:click="toggleClimateSeries(line)"
                  x-on:mouseenter="hoverClimateSeries(line)"
                  x-on:mouseleave="clearClimateSeriesHover"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" x-bind:style="line.dotStyle" />
                    <div class="min-w-0 flex flex-col">
                      <span class="text-xs font-semibold truncate" x-text="line.roomLabel" />
                      <span class="text-[10px] opacity-55 truncate" x-text="line.subLabel" />
                    </div>
                  </div>
                  <div class="flex flex-col items-end gap-0.5 shrink-0">
                    <span class="text-xs font-mono font-bold tabular-nums" x-text="line.currentValueLabel" />
                    <span
                      class="badge badge-xs font-mono"
                      x-show="line.hasDewPointInfo"
                      x-bind:class="line.dewPointBadgeClass"
                      x-text="line.dewPointLabel"
                    />
                  </div>
                </button>
              </template>
            </div>
          </div>
        </section>

        {/* Tab: Devices (Smart-Home-First) */}
        <section class="flex flex-col gap-3" x-show="isTabDevices">
          <div
            class="card bg-base-200/60 border border-base-content/10 p-6 text-center text-sm opacity-65"
            x-show="hasNoDevices"
            style="display: none;"
          >
            Noch keine Zigbee-Geräte gepairt. Klicke oben auf „Anlernen (60s)“, sobald der SLZB-06U verbunden ist.
          </div>

          <div class="flex items-center gap-2" x-show="hasDevices">
            <label class="input input-sm input-bordered flex items-center gap-2 flex-1 bg-base-100">
              <span class="opacity-50 text-xs">🔍</span>
              <input
                type="text"
                class="grow text-sm"
                placeholder="Geräte filtern (Raum, Name, Modell, ID …)"
                x-model="deviceFilter"
              />
              <button
                type="button"
                class="btn btn-xs btn-ghost btn-circle"
                x-show="hasDeviceFilter"
                x-on:click="clearDeviceFilter"
                aria-label="Filter zurücksetzen"
              >
                ✕
              </button>
            </label>
            <span class="badge badge-sm badge-ghost font-mono shrink-0" x-show="hasDeviceFilter" x-text="deviceFilterCountLabel" />
          </div>

          <div
            class="card bg-base-200/60 border border-base-content/10 p-5 text-center text-sm opacity-65"
            x-show="hasNoFilteredDevices"
            style="display: none;"
          >
            Keine Geräte passend zum Filter gefunden.
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5" x-show="hasDevices">
            <template x-for="device in filteredDevices" x-bind:key="device.ieeeAddr">
              <article class="card bg-base-100 border border-base-content/10 shadow-sm hover:border-base-content/20 transition-colors p-4 flex flex-col justify-between gap-3.5">
                {/* Card Header */}
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0 flex flex-col gap-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <h3 class="font-semibold text-base leading-tight truncate" x-text="device.friendlyName" />
                      <span
                        class="badge badge-xs badge-primary badge-outline"
                        x-show="device.room"
                        x-text="device.room"
                      />
                      <span class="badge badge-xs badge-ghost opacity-70" x-text="deviceTypeBadge(device)" />
                    </div>
                    <div class="text-[11px] font-mono opacity-50 truncate" x-text="deviceSubtitle(device)" />
                  </div>

                  {/* Actuator Switch Controls (only shown for actuators) */}
                  <div class="flex items-center gap-1 shrink-0" x-show="showSwitchControls(device)">
                    <button
                      type="button"
                      class="btn btn-xs"
                      x-bind:class="onBtnClass(device)"
                      x-bind:disabled="busy"
                      x-on:click="turnOn(device)"
                    >
                      An
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs"
                      x-bind:class="offBtnClass(device)"
                      x-bind:disabled="busy"
                      x-on:click="requestTurnOff(device)"
                    >
                      Aus
                    </button>
                  </div>
                </div>

                {/* Live KPI Tiles */}
                <div class="grid grid-cols-2 gap-2.5">
                  <div
                    class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2.5 flex flex-col gap-0.5"
                    x-show="hasTemp(device)"
                  >
                    <span class="text-[11px] uppercase tracking-wider opacity-60">Temperatur</span>
                    <span class="text-2xl font-bold font-mono tabular-nums text-warning" x-text="formatTemp(device)" />
                  </div>

                  <div
                    class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2.5 flex flex-col gap-0.5"
                    x-show="hasHumidity(device)"
                  >
                    <span class="text-[11px] uppercase tracking-wider opacity-60">Luftfeuchte</span>
                    <span class="text-2xl font-bold font-mono tabular-nums text-info" x-text="formatHumidity(device)" />
                  </div>

                  <div
                    class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2.5 flex flex-col gap-1"
                    x-show="hasDewPoint(device)"
                  >
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-[11px] uppercase tracking-wider opacity-60">Taupunkt</span>
                      <span class="badge badge-xs font-mono" x-bind:class="dewPointBadgeClass(device)" x-text="dewPointStatusLabel(device)" />
                    </div>
                    <span class="text-xl font-bold font-mono tabular-nums text-success" x-text="formatDewPoint(device)" />
                  </div>

                  <div
                    class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2.5 flex flex-col gap-0.5"
                    x-show="hasPressure(device)"
                  >
                    <span class="text-[11px] uppercase tracking-wider opacity-60">Luftdruck</span>
                    <span class="text-2xl font-bold font-mono tabular-nums text-accent" x-text="formatPressure(device)" />
                  </div>

                  <div
                    class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2.5 flex flex-col gap-1"
                    x-show="hasOccupancy(device)"
                  >
                    <span class="text-[11px] uppercase tracking-wider opacity-60">Bewegung</span>
                    <div>
                      <span
                        class="badge badge-sm font-semibold"
                        x-bind:class="occupancyBadgeClass(device)"
                        x-text="formatOccupancy(device)"
                      />
                    </div>
                  </div>

                  <div
                    class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2.5 flex flex-col gap-0.5"
                    x-show="hasIllumination(device)"
                  >
                    <span class="text-[11px] uppercase tracking-wider opacity-60">Umgebungslicht</span>
                    <span class="text-lg font-bold font-mono" x-text="formatIllumination(device)" />
                  </div>

                  <div
                    class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2.5 flex flex-col gap-1"
                    x-show="hasSwitchState(device)"
                  >
                    <span class="text-[11px] uppercase tracking-wider opacity-60">Schaltzustand</span>
                    <div>
                      <span class="badge badge-sm font-semibold" x-bind:class="switchBadgeClass(device)" x-text="formatSwitchState(device)" />
                    </div>
                  </div>

                  <div
                    class="bg-base-200/75 border border-base-content/5 rounded-lg px-3 py-2.5 flex flex-col gap-0.5"
                    x-show="hasBrightness(device)"
                  >
                    <span class="text-[11px] uppercase tracking-wider opacity-60">Helligkeit</span>
                    <span class="text-2xl font-bold font-mono tabular-nums" x-text="formatBrightness(device)" />
                  </div>

                  <div
                    class="col-span-2 bg-base-200/50 rounded-lg px-3 py-2.5 text-xs opacity-55 italic"
                    x-show="hasNoMetrics(device)"
                  >
                    Warte auf ersten Messwert …
                  </div>
                </div>

                {/* Inline Rename Form */}
                <div
                  class="flex flex-wrap items-center gap-2 bg-base-200 rounded-lg p-2.5 border border-base-content/10"
                  x-show="isEditing(device)"
                >
                  <input
                    type="text"
                    class="input input-xs input-bordered flex-1 min-w-32"
                    placeholder="Gerätename"
                    x-model="editName"
                  />
                  <input
                    type="text"
                    class="input input-xs input-bordered w-32"
                    placeholder="Raum (optional)"
                    x-model="editRoom"
                  />
                  <button
                    type="button"
                    class="btn btn-xs btn-primary"
                    x-bind:disabled="busy"
                    x-on:click="saveDeviceMetadata(device)"
                  >
                    Speichern
                  </button>
                  <button type="button" class="btn btn-xs btn-ghost" x-on:click="cancelEdit">Abbrechen</button>
                </div>

                {/* Card Footer: Battery / LQI + Actions */}
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-base-content/10">
                  <div class="flex items-center gap-3 text-xs font-mono">
                    <span x-show="hasBattery(device)" x-bind:class="batteryTextClass(device)" x-text="formatBattery(device)" />
                    <span class="opacity-55" x-show="hasLqi(device)" x-text="formatLqi(device)" />
                  </div>
                  <div class="flex items-center gap-1 ml-auto">
                    <button
                      type="button"
                      class="btn btn-xs"
                      x-bind:class="chartBtnClass(device)"
                      x-on:click="toggleChart(device)"
                    >
                      Verlauf
                    </button>
                    <button type="button" class="btn btn-xs btn-ghost" x-on:click="openDeviceRules(device)">
                      Regeln
                    </button>
                    <button type="button" class="btn btn-xs btn-ghost" x-on:click="startEditDevice(device)">
                      Umbenennen
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs"
                      x-bind:class="copyIdBtnClass(device)"
                      x-bind:title="device.ieeeAddr"
                      x-on:click="copyDeviceId(device)"
                      x-text="copyIdBtnLabel(device)"
                    />
                  </div>
                </div>
              </article>
            </template>
          </div>
        </section>

        {/* Tab: Rules */}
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

        {/* Tab: Live Events */}
        <section
          class="card bg-base-200/80 border border-base-content/10 p-4 flex flex-col gap-3"
          x-show="isTabEvents"
          style="display: none;"
        >
          <h2 class="font-semibold text-sm uppercase tracking-wider opacity-80">Letzte Events</h2>
          <div class="text-sm opacity-60" x-show="hasNoEvents">Keine Events vorhanden.</div>
          <div class="flex flex-col gap-1.5 max-h-96 overflow-y-auto" x-show="hasEvents">
            <template x-for="ev in events" x-bind:key="ev.id">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs bg-base-100 rounded-lg px-3 py-2 border border-base-content/5">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="badge badge-xs badge-outline font-mono" x-text="ev.type" />
                  <span class="font-semibold" x-text="ev.friendlyName" />
                  <span class="font-mono opacity-75" x-text="formatJson(ev.metrics)" />
                </div>
                <span class="font-mono opacity-50" x-text="formatTime(ev.ts)" />
              </div>
            </template>
          </div>
        </section>

        {/* Matter Pairing Overlay Modal */}
        <div class="modal" x-bind:class="matterModalClass" x-show="showMatterQr" style="display: none;">
          <div class="modal-box max-w-md w-full flex flex-col gap-4">
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-semibold text-sm uppercase tracking-wider opacity-80">Matter Bridge koppeln</h3>
              <button type="button" class="btn btn-xs btn-circle btn-ghost" aria-label="Schließen" x-on:click="closeMatterQr">✕</button>
            </div>
            <div class="flex flex-col sm:flex-row items-center gap-4">
              <img
                class="w-40 h-40 bg-white p-2 rounded-lg shrink-0 shadow-sm"
                alt="Matter QR-Code"
                x-bind:src="status.matter.qrDataUrl"
              />
              <div class="flex flex-col gap-2 text-xs min-w-0">
                <div class="opacity-80 leading-relaxed">
                  In Google Home oder Apple Home: <strong>Gerät hinzufügen → Matter-kompatibles Gerät</strong>{" "}
                  und den QR-Code scannen oder den Code manuell eingeben.
                </div>
                <div class="font-mono bg-base-200 rounded-lg px-3 py-2 border border-base-content/10">
                  Code: <strong class="select-all" x-text="status.matter.manualPairingCode" />
                </div>
                <div class="font-mono opacity-55" x-text="matterIdsLabel" />
              </div>
            </div>
          </div>
          <div class="modal-backdrop" x-on:click="closeMatterQr" />
        </div>

        {/* Chart Overlay Dialog */}
        <div class="modal" x-bind:class="chartModalClass" x-show="hasOpenChart" style="display: none;">
          <div class="modal-box max-w-[calc(100vw-1.5rem)] sm:max-w-4xl w-full flex flex-col gap-4 overflow-x-hidden">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <h2 class="font-semibold text-sm uppercase tracking-wider opacity-80">Verlauf</h2>
                <span class="badge badge-sm badge-primary badge-outline font-mono truncate" x-text="selectedChartDeviceLabel" />
              </div>
              <div class="flex items-center gap-2">
                <div class="join">
                  <button type="button" class="btn btn-xs join-item" x-bind:class="rangeBtnClass1h" x-on:click="setHistoryRange1h">1h</button>
                  <button type="button" class="btn btn-xs join-item" x-bind:class="rangeBtnClass6h" x-on:click="setHistoryRange6h">6h</button>
                  <button type="button" class="btn btn-xs join-item" x-bind:class="rangeBtnClass24h" x-on:click="setHistoryRange24h">24h</button>
                  <button type="button" class="btn btn-xs join-item" x-bind:class="rangeBtnClass7d" x-on:click="setHistoryRange7d">7d</button>
                </div>
                <button type="button" class="btn btn-xs btn-circle btn-ghost" aria-label="Schließen" x-on:click="closeChart">✕</button>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Temperature Chart Card */}
              <div class="card bg-base-200/80 border border-base-content/10 p-3.5 flex flex-col gap-2.5" x-show="chartShowsTemp">
                <div class="flex items-baseline justify-between gap-2">
                  <span class="text-xs font-semibold uppercase tracking-wider opacity-70">Temperatur</span>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[11px] uppercase opacity-50">Aktuell</span>
                    <span class="text-lg font-bold font-mono tabular-nums text-warning" x-text="tempCurrentLabel" />
                  </div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-1.5">
                    <span class="badge badge-xs badge-ghost font-mono" x-text="tempMinLabel" />
                    <span class="badge badge-xs badge-ghost font-mono" x-text="tempMaxLabel" />
                  </div>
                  <span class="font-mono text-[11px] opacity-55" x-text="chartTimeSpanLabel" />
                </div>
                <div class="w-full h-44 bg-base-100 rounded-lg p-2 flex flex-col justify-center border border-base-content/5">
                  <span class="text-xs opacity-50 text-center" x-show="hasNoTempPoints">Noch keine Verlaufsdaten</span>
                  <div class="flex flex-1 min-h-0 min-w-0 gap-1.5" x-show="hasTempPoints">
                    <div class="w-9 shrink-0 flex flex-col justify-between text-right text-[10px] font-mono opacity-50 py-1">
                      <span x-text="tempAxisMaxLabel" />
                      <span x-text="tempAxisMidLabel" />
                      <span x-text="tempAxisMinLabel" />
                    </div>
                    <svg
                      viewBox="0 0 320 110"
                      class="w-full min-w-0 flex-1 h-full overflow-visible cursor-crosshair touch-none"
                      x-on:pointerdown="onTempChartMove"
                      x-on:pointermove="onTempChartMove"
                      x-on:mouseleave="clearTempChartHover"
                      x-on:pointercancel="clearTempChartHover"
                    >
                      <line x1="0" y1="27.5" x2="320" y2="27.5" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <line x1="0" y1="55" x2="320" y2="55" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <line x1="0" y1="82.5" x2="320" y2="82.5" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <path x-bind:d="tempAreaPath" fill="currentColor" class="text-warning/15" />
                      <path
                        x-bind:d="tempLinePath"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        class="text-warning"
                      />
                      <circle x-bind:cx="tempLastX" x-bind:cy="tempLastY" r="3.5" fill="currentColor" class="text-warning" />
                      <line
                        x-show="hasTempHover"
                        x-bind:x1="tempHoverX"
                        x-bind:x2="tempHoverX"
                        y1="0"
                        y2="110"
                        stroke="currentColor"
                        stroke-opacity="0.35"
                        stroke-dasharray="2 2"
                      />
                      <circle
                        x-show="hasTempHover"
                        x-bind:cx="tempHoverX"
                        x-bind:cy="tempHoverY"
                        r="4.5"
                        fill="currentColor"
                        class="text-warning"
                      />
                    </svg>
                  </div>
                  <div class="flex justify-between pl-10 text-[10px] font-mono opacity-50 pt-0.5" x-show="hasTempPoints">
                    <span x-text="chartXStartLabel" />
                    <span x-text="chartXMidLabel" />
                    <span x-text="chartXEndLabel" />
                  </div>
                </div>
              </div>

              {/* Humidity Chart Card */}
              <div class="card bg-base-200/80 border border-base-content/10 p-3.5 flex flex-col gap-2.5" x-show="chartShowsHumidity">
                <div class="flex items-baseline justify-between gap-2">
                  <span class="text-xs font-semibold uppercase tracking-wider opacity-70">Luftfeuchtigkeit</span>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[11px] uppercase opacity-50">Aktuell</span>
                    <span class="text-lg font-bold font-mono tabular-nums text-info" x-text="humCurrentLabel" />
                  </div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-1.5">
                    <span class="badge badge-xs badge-ghost font-mono" x-text="humMinLabel" />
                    <span class="badge badge-xs badge-ghost font-mono" x-text="humMaxLabel" />
                  </div>
                  <span class="font-mono text-[11px] opacity-55" x-text="chartTimeSpanLabel" />
                </div>
                <div class="w-full h-44 bg-base-100 rounded-lg p-2 flex flex-col justify-center border border-base-content/5">
                  <span class="text-xs opacity-50 text-center" x-show="hasNoHumPoints">Noch keine Verlaufsdaten</span>
                  <div class="flex flex-1 min-h-0 min-w-0 gap-1.5" x-show="hasHumPoints">
                    <div class="w-9 shrink-0 flex flex-col justify-between text-right text-[10px] font-mono opacity-50 py-1">
                      <span x-text="humAxisMaxLabel" />
                      <span x-text="humAxisMidLabel" />
                      <span x-text="humAxisMinLabel" />
                    </div>
                    <svg
                      viewBox="0 0 320 110"
                      class="w-full min-w-0 flex-1 h-full overflow-visible cursor-crosshair touch-none"
                      x-on:pointerdown="onHumChartMove"
                      x-on:pointermove="onHumChartMove"
                      x-on:mouseleave="clearHumChartHover"
                      x-on:pointercancel="clearHumChartHover"
                    >
                      <line x1="0" y1="27.5" x2="320" y2="27.5" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <line x1="0" y1="55" x2="320" y2="55" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <line x1="0" y1="82.5" x2="320" y2="82.5" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <path x-bind:d="humAreaPath" fill="currentColor" class="text-info/15" />
                      <path
                        x-bind:d="humLinePath"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        class="text-info"
                      />
                      <circle x-bind:cx="humLastX" x-bind:cy="humLastY" r="3.5" fill="currentColor" class="text-info" />
                      <line
                        x-show="hasHumHover"
                        x-bind:x1="humHoverX"
                        x-bind:x2="humHoverX"
                        y1="0"
                        y2="110"
                        stroke="currentColor"
                        stroke-opacity="0.35"
                        stroke-dasharray="2 2"
                      />
                      <circle
                        x-show="hasHumHover"
                        x-bind:cx="humHoverX"
                        x-bind:cy="humHoverY"
                        r="4.5"
                        fill="currentColor"
                        class="text-info"
                      />
                    </svg>
                  </div>
                  <div class="flex justify-between pl-10 text-[10px] font-mono opacity-50 pt-0.5" x-show="hasHumPoints">
                    <span x-text="chartXStartLabel" />
                    <span x-text="chartXMidLabel" />
                    <span x-text="chartXEndLabel" />
                  </div>
                </div>
              </div>

              {/* Pressure / Barometer Chart Card */}
              <div class="card bg-base-200/80 border border-base-content/10 p-3.5 flex flex-col gap-2.5" x-show="chartShowsPressure">
                <div class="flex items-baseline justify-between gap-2">
                  <span class="text-xs font-semibold uppercase tracking-wider opacity-70">Luftdruck (Barometer)</span>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[11px] uppercase opacity-50">Aktuell</span>
                    <span class="text-lg font-bold font-mono tabular-nums text-accent" x-text="pressureCurrentLabel" />
                  </div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-1.5">
                    <span class="badge badge-xs badge-ghost font-mono" x-text="pressureMinLabel" />
                    <span class="badge badge-xs badge-ghost font-mono" x-text="pressureMaxLabel" />
                  </div>
                  <span class="font-mono text-[11px] opacity-55" x-text="chartTimeSpanLabel" />
                </div>
                <div class="w-full h-44 bg-base-100 rounded-lg p-2 flex flex-col justify-center border border-base-content/5">
                  <span class="text-xs opacity-50 text-center" x-show="hasNoPressurePoints">Noch keine Verlaufsdaten</span>
                  <div class="flex flex-1 min-h-0 min-w-0 gap-1.5" x-show="hasPressurePoints">
                    <div class="w-9 shrink-0 flex flex-col justify-between text-right text-[10px] font-mono opacity-50 py-1">
                      <span x-text="pressureAxisMaxLabel" />
                      <span x-text="pressureAxisMidLabel" />
                      <span x-text="pressureAxisMinLabel" />
                    </div>
                    <svg
                      viewBox="0 0 320 110"
                      class="w-full min-w-0 flex-1 h-full overflow-visible cursor-crosshair touch-none"
                      x-on:pointerdown="onPressureChartMove"
                      x-on:pointermove="onPressureChartMove"
                      x-on:mouseleave="clearPressureChartHover"
                      x-on:pointercancel="clearPressureChartHover"
                    >
                      <line x1="0" y1="27.5" x2="320" y2="27.5" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <line x1="0" y1="55" x2="320" y2="55" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <line x1="0" y1="82.5" x2="320" y2="82.5" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <path x-bind:d="pressureAreaPath" fill="currentColor" class="text-accent/15" />
                      <path
                        x-bind:d="pressureLinePath"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        class="text-accent"
                      />
                      <circle x-bind:cx="pressureLastX" x-bind:cy="pressureLastY" r="3.5" fill="currentColor" class="text-accent" />
                      <line
                        x-show="hasPressureHover"
                        x-bind:x1="pressureHoverX"
                        x-bind:x2="pressureHoverX"
                        y1="0"
                        y2="110"
                        stroke="currentColor"
                        stroke-opacity="0.35"
                        stroke-dasharray="2 2"
                      />
                      <circle
                        x-show="hasPressureHover"
                        x-bind:cx="pressureHoverX"
                        x-bind:cy="pressureHoverY"
                        r="4.5"
                        fill="currentColor"
                        class="text-accent"
                      />
                    </svg>
                  </div>
                  <div class="flex justify-between pl-10 text-[10px] font-mono opacity-50 pt-0.5" x-show="hasPressurePoints">
                    <span x-text="chartXStartLabel" />
                    <span x-text="chartXMidLabel" />
                    <span x-text="chartXEndLabel" />
                  </div>
                </div>
              </div>

              {/* Occupancy / Motion Chart Card */}
              <div class="card bg-base-200/80 border border-base-content/10 p-3.5 flex flex-col gap-2.5" x-show="chartShowsOccupancy">
                <div class="flex items-baseline justify-between gap-2">
                  <span class="text-xs font-semibold uppercase tracking-wider opacity-70">Bewegung</span>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[11px] uppercase opacity-50">Aktuell</span>
                    <span class="text-lg font-bold font-mono text-warning" x-text="occupancyCurrentLabel" />
                  </div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-1.5">
                    <span class="badge badge-xs badge-ghost font-mono" x-text="occupancyMotionCountLabel" />
                    <span class="badge badge-xs badge-warning badge-outline font-mono" x-show="hasOccupancyHover" x-text="occupancyHoverText" />
                  </div>
                  <span class="font-mono text-[11px] opacity-55" x-text="chartTimeSpanLabel" />
                </div>
                <div class="w-full h-36 bg-base-100 rounded-lg p-2 flex flex-col justify-center border border-base-content/5">
                  <span class="text-xs opacity-50 text-center" x-show="hasNoOccupancyPoints">Noch keine Verlaufsdaten</span>
                  <div class="flex flex-1 min-h-0 min-w-0 gap-1.5" x-show="hasOccupancyPoints">
                    <div class="w-9 shrink-0 flex flex-col justify-between text-right text-[10px] font-mono opacity-50 py-1">
                      <span>Aktiv</span>
                      <span>Ruhig</span>
                    </div>
                    <svg
                      viewBox="0 0 320 110"
                      class="w-full min-w-0 flex-1 h-full overflow-visible cursor-crosshair touch-none"
                      x-on:pointerdown="onOccupancyChartMove"
                      x-on:pointermove="onOccupancyChartMove"
                      x-on:mouseleave="clearOccupancyChartHover"
                      x-on:pointercancel="clearOccupancyChartHover"
                    >
                      <line x1="0" y1="55" x2="320" y2="55" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
                      <path
                        x-bind:d="occupancyLinePath"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="3"
                        stroke-linecap="round"
                        class="text-warning"
                      />
                      <line
                        x-show="hasOccupancyHover"
                        x-bind:x1="occupancyHoverLineX"
                        x-bind:x2="occupancyHoverLineX"
                        y1="0"
                        y2="110"
                        stroke="currentColor"
                        stroke-opacity="0.35"
                        stroke-dasharray="2 2"
                      />
                    </svg>
                  </div>
                  <div class="flex justify-between pl-10 text-[10px] font-mono opacity-50 pt-0.5" x-show="hasOccupancyPoints">
                    <span x-text="motionXStartLabel" />
                    <span x-text="motionXMidLabel" />
                    <span x-text="motionXEndLabel" />
                  </div>
                </div>
                <div class="flex flex-col gap-1 max-h-28 overflow-y-auto text-xs" x-show="hasOccupancyPoints">
                  <template x-for="item in occupancyTimeline" x-bind:key="item.key">
                    <div class="flex items-center justify-between gap-2 px-2 py-1 rounded bg-base-100/70">
                      <span class="font-mono opacity-60" x-text="item.timeLabel" />
                      <span class="badge badge-xs" x-bind:class="item.badgeClass" x-text="item.label" />
                    </div>
                  </template>
                </div>
              </div>

              {/* Illumination Chart Card */}
              <div class="card bg-base-200/80 border border-base-content/10 p-3.5 flex flex-col gap-2.5" x-show="chartShowsIllumination">
                <div class="flex items-baseline justify-between gap-2">
                  <span class="text-xs font-semibold uppercase tracking-wider opacity-70">Umgebungslicht</span>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[11px] uppercase opacity-50">Aktuell</span>
                    <span class="text-lg font-bold font-mono text-info" x-text="illuminationCurrentLabel" />
                  </div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span class="font-mono text-[11px] opacity-55" x-text="chartTimeSpanLabel" />
                </div>
                <div class="flex flex-col gap-1 max-h-60 overflow-y-auto text-xs bg-base-100 rounded-lg p-2 border border-base-content/5">
                  <span class="text-xs opacity-50 text-center py-6" x-show="hasNoIlluminationPoints">Noch keine Verlaufsdaten</span>
                  <template x-for="item in illuminationTimeline" x-bind:key="item.key">
                    <div class="flex items-center justify-between gap-2 px-2 py-1 rounded bg-base-200/60">
                      <span class="font-mono opacity-60" x-text="item.timeLabel" />
                      <span class="badge badge-xs" x-bind:class="item.badgeClass" x-text="item.label" />
                    </div>
                  </template>
                </div>
              </div>
            </div>

            <div class="flex items-center justify-end text-[11px] font-mono opacity-55" x-text="chartPointsCountLabel" />
          </div>
          <div class="modal-backdrop" x-on:click="closeChart" />
        </div>

        {/* Confirm Turn-Off Modal */}
        <div class="modal" x-bind:class="confirmModalClass" x-show="hasConfirmOffDevice" style="display: none;">
          <div class="modal-box max-w-sm">
            <h3 class="font-bold text-base">Gerät ausschalten?</h3>
            <p class="py-3 text-sm opacity-80" x-text="confirmOffMessage" />
            <div class="modal-action">
              <button type="button" class="btn btn-sm btn-ghost" x-on:click="cancelTurnOff">Abbrechen</button>
              <button type="button" class="btn btn-sm btn-error" x-bind:disabled="busy" x-on:click="confirmTurnOff">
                Ausschalten
              </button>
            </div>
          </div>
          <div class="modal-backdrop" x-on:click="cancelTurnOff" />
        </div>
      </div>
    </div>
  );
};
