/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

interface MetricChartCardProps {
  showExpr: string;
  title: string;
  colorClass: string;
  areaColorClass: string;
  currentExpr: string;
  minExpr: string;
  maxExpr: string;
  noPointsExpr: string;
  hasPointsExpr: string;
  axisMaxExpr: string;
  axisMidExpr: string;
  axisMinExpr: string;
  moveHandler: string;
  clearHandler: string;
  areaExpr: string;
  lineExpr: string;
  lastXExpr: string;
  lastYExpr: string;
  hasHoverExpr: string;
  hoverXExpr: string;
  hoverYExpr: string;
}

/** Wiederverwendbare Verlaufs-Diagramm-Karte für Temperatur, Luftfeuchte und Luftdruck. */
const MetricChartCard = (p: MetricChartCardProps) => (
  <div class="card bg-base-200/80 border border-base-content/10 p-3.5 flex flex-col gap-2.5" x-show={p.showExpr}>
    <div class="flex items-baseline justify-between gap-2">
      <span class="text-xs font-semibold uppercase tracking-wider opacity-70">{p.title}</span>
      <div class="flex items-center gap-1.5">
        <span class="text-[11px] uppercase opacity-50">Aktuell</span>
        <span class={`text-lg font-bold font-mono tabular-nums ${p.colorClass}`} x-text={p.currentExpr} />
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex items-center gap-1.5">
        <span class="badge badge-xs badge-ghost font-mono" x-text={p.minExpr} />
        <span class="badge badge-xs badge-ghost font-mono" x-text={p.maxExpr} />
      </div>
      <span class="font-mono text-[11px] opacity-55" x-text="chartTimeSpanLabel" />
    </div>
    <div class="w-full h-44 bg-base-100 rounded-lg p-2 flex flex-col justify-center border border-base-content/5">
      <span class="text-xs opacity-50 text-center" x-show={p.noPointsExpr}>Noch keine Verlaufsdaten</span>
      <div class="flex flex-1 min-h-0 min-w-0 gap-1.5" x-show={p.hasPointsExpr}>
        <div class="w-9 shrink-0 flex flex-col justify-between text-right text-[10px] font-mono opacity-50 py-1">
          <span x-text={p.axisMaxExpr} />
          <span x-text={p.axisMidExpr} />
          <span x-text={p.axisMinExpr} />
        </div>
        <svg
          viewBox="0 0 320 110"
          class="w-full min-w-0 flex-1 h-full overflow-visible cursor-crosshair touch-none"
          x-on:pointerdown={p.moveHandler}
          x-on:pointermove={p.moveHandler}
          x-on:mouseleave={p.clearHandler}
          x-on:pointercancel={p.clearHandler}
        >
          <line x1="0" y1="27.5" x2="320" y2="27.5" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
          <line x1="0" y1="55" x2="320" y2="55" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
          <line x1="0" y1="82.5" x2="320" y2="82.5" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
          <path x-bind:d={p.areaExpr} fill="currentColor" class={p.areaColorClass} />
          <path
            x-bind:d={p.lineExpr}
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            class={p.colorClass}
          />
          <circle x-bind:cx={p.lastXExpr} x-bind:cy={p.lastYExpr} r="3.5" fill="currentColor" class={p.colorClass} />
          <line
            x-show={p.hasHoverExpr}
            x-bind:x1={p.hoverXExpr}
            x-bind:x2={p.hoverXExpr}
            y1="0"
            y2="110"
            stroke="currentColor"
            stroke-opacity="0.35"
            stroke-dasharray="2 2"
          />
          <circle
            x-show={p.hasHoverExpr}
            x-bind:cx={p.hoverXExpr}
            x-bind:cy={p.hoverYExpr}
            r="4.5"
            fill="currentColor"
            class={p.colorClass}
          />
        </svg>
      </div>
      <div class="flex justify-between pl-10 text-[10px] font-mono opacity-50 pt-0.5" x-show={p.hasPointsExpr}>
        <span x-text="chartXStartLabel" />
        <span x-text="chartXMidLabel" />
        <span x-text="chartXEndLabel" />
      </div>
    </div>
  </div>
);

/** Geräte-Verlaufs-Modal mit Zeitbereichs-Umschalter und Sensor-Diagrammen. */
export const DeviceHistoryModal = () => (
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
        <MetricChartCard
          showExpr="chartShowsTemp"
          title="Temperatur"
          colorClass="text-warning"
          areaColorClass="text-warning/15"
          currentExpr="tempCurrentLabel"
          minExpr="tempMinLabel"
          maxExpr="tempMaxLabel"
          noPointsExpr="hasNoTempPoints"
          hasPointsExpr="hasTempPoints"
          axisMaxExpr="tempAxisMaxLabel"
          axisMidExpr="tempAxisMidLabel"
          axisMinExpr="tempAxisMinLabel"
          moveHandler="onTempChartMove"
          clearHandler="clearTempChartHover"
          areaExpr="tempAreaPath"
          lineExpr="tempLinePath"
          lastXExpr="tempLastX"
          lastYExpr="tempLastY"
          hasHoverExpr="hasTempHover"
          hoverXExpr="tempHoverX"
          hoverYExpr="tempHoverY"
        />

        <MetricChartCard
          showExpr="chartShowsHumidity"
          title="Luftfeuchtigkeit"
          colorClass="text-info"
          areaColorClass="text-info/15"
          currentExpr="humCurrentLabel"
          minExpr="humMinLabel"
          maxExpr="humMaxLabel"
          noPointsExpr="hasNoHumPoints"
          hasPointsExpr="hasHumPoints"
          axisMaxExpr="humAxisMaxLabel"
          axisMidExpr="humAxisMidLabel"
          axisMinExpr="humAxisMinLabel"
          moveHandler="onHumChartMove"
          clearHandler="clearHumChartHover"
          areaExpr="humAreaPath"
          lineExpr="humLinePath"
          lastXExpr="humLastX"
          lastYExpr="humLastY"
          hasHoverExpr="hasHumHover"
          hoverXExpr="humHoverX"
          hoverYExpr="humHoverY"
        />

        <MetricChartCard
          showExpr="chartShowsPressure"
          title="Luftdruck (Barometer)"
          colorClass="text-accent"
          areaColorClass="text-accent/15"
          currentExpr="pressureCurrentLabel"
          minExpr="pressureMinLabel"
          maxExpr="pressureMaxLabel"
          noPointsExpr="hasNoPressurePoints"
          hasPointsExpr="hasPressurePoints"
          axisMaxExpr="pressureAxisMaxLabel"
          axisMidExpr="pressureAxisMidLabel"
          axisMinExpr="pressureAxisMinLabel"
          moveHandler="onPressureChartMove"
          clearHandler="clearPressureChartHover"
          areaExpr="pressureAreaPath"
          lineExpr="pressureLinePath"
          lastXExpr="pressureLastX"
          lastYExpr="pressureLastY"
          hasHoverExpr="hasPressureHover"
          hoverXExpr="pressureHoverX"
          hoverYExpr="pressureHoverY"
        />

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
);
