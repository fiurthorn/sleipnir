/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Geräte-Tab mit Live-Filter, Aktorkontrollen, KPI-Kacheln und Inline-Umbenennung. */
export const DevicesTab = () => (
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
);
