/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Hausklima-Tab mit Live-Index, Multi-Sensor-Chart und interaktiver Raum-Legende. */
export const ClimateTab = () => (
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
                <span class="text-[10px] opacity-55 truncate" x-show="line.subLabel" x-text="line.subLabel" />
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
);
