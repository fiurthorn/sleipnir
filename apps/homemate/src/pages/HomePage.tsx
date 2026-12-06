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

      <div x-data="homemate" class="max-w-5xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-5 flex-1">
        <header class="flex flex-wrap justify-between items-center gap-3 border-b border-base-content/15 pb-4">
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

        {/* Status Cards */}
        <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="card bg-base-200 border border-base-content/10 p-4">
            <div class="text-xs opacity-60 uppercase tracking-wider">Zigbee Hub (SLZB-06U)</div>
            <div class="mt-1 flex items-center gap-2">
              <span
                class="badge badge-sm"
                x-bind:class="zigbeeBadgeClass"
                x-text="zigbeeStatusLabel"
              />
              <span class="font-mono text-xs opacity-75" x-text="zigbeeAddress" />
            </div>
            <div
              class="text-xs text-error mt-1 font-mono break-all"
              x-show="status.zigbee.lastError"
              x-text="status.zigbee.lastError"
            />
          </div>

          <div class="card bg-base-200 border border-base-content/10 p-4">
            <div class="text-xs opacity-60 uppercase tracking-wider">InfluxDB Sink</div>
            <div class="mt-1 flex items-center gap-2">
              <span
                class="badge badge-sm"
                x-bind:class="influxBadgeClass"
                x-text="influxStatusLabel"
              />
              <span class="font-mono text-xs opacity-75" x-text="influxWrittenLabel" />
            </div>
            <div
              class="text-xs text-error mt-1 font-mono break-all"
              x-show="status.influx.lastError"
              x-text="status.influx.lastError"
            />
          </div>

          <div class="card bg-base-200 border border-base-content/10 p-4">
            <div class="text-xs opacity-60 uppercase tracking-wider">Matter Bridge</div>
            <div class="mt-1 flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span
                  class="badge badge-sm"
                  x-bind:class="matterBadgeClass"
                  x-text="matterStatusLabel"
                />
                <span class="font-mono text-xs opacity-75" x-text="matterPortLabel" />
              </div>
              <button
                type="button"
                class="btn btn-xs btn-outline"
                x-show="hasMatterQr"
                x-on:click="toggleMatterQr"
              >
                QR / Code
              </button>
            </div>
            <div
              class="text-xs text-error mt-1 font-mono break-all"
              x-show="status.matter.lastError"
              x-text="status.matter.lastError"
            />
          </div>

          <div class="card bg-base-200 border border-base-content/10 p-4">
            <div class="text-xs opacity-60 uppercase tracking-wider">Gepairte Geräte</div>
            <div class="mt-1 text-2xl font-bold font-mono" x-text="devices.length" />
          </div>
        </section>

        {/* Matter Pairing Panel (on demand) */}
        <section
          class="card bg-base-200 border border-base-content/10 p-4 flex flex-col sm:flex-row items-center gap-4"
          x-show="showMatterQr"
          style="display: none;"
        >
          <img
            class="w-44 h-44 bg-white p-2 rounded-lg shrink-0"
            alt="Matter QR-Code"
            x-bind:src="status.matter.qrDataUrl"
          />
          <div class="flex flex-col gap-1.5 text-xs min-w-0">
            <div class="font-semibold text-sm">Matter Bridge in Google Home koppeln</div>
            <div class="opacity-75">
              In der Google Home App: <strong>Gerät hinzufügen → Matter-kompatibles Gerät</strong>{" "}
              und diesen QR-Code scannen (oder Code manuell eingeben).
            </div>
            <div class="font-mono bg-base-100 rounded px-2.5 py-1.5 border border-base-content/10">
              Pairing-Code: <strong x-text="status.matter.manualPairingCode" />
            </div>
            <div class="font-mono opacity-60" x-text="matterIdsLabel" />
          </div>
        </section>

        {/* Temperature & Humidity Charts (on demand) */}
        <section class="card bg-base-200 border border-base-content/10 p-4 flex flex-col gap-3" x-show="hasOpenChart">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h2 class="font-semibold text-sm uppercase tracking-wider opacity-80">Verlauf</h2>
              <span class="badge badge-sm badge-primary badge-outline font-mono" x-text="selectedChartDeviceLabel" />
            </div>
            <div class="flex items-center gap-2">
              <div class="join">
                <button
                  type="button"
                  class="btn btn-xs join-item"
                  x-bind:class="rangeBtnClass1h"
                  x-on:click="setHistoryRange1h"
                >
                  1h
                </button>
                <button
                  type="button"
                  class="btn btn-xs join-item"
                  x-bind:class="rangeBtnClass6h"
                  x-on:click="setHistoryRange6h"
                >
                  6h
                </button>
                <button
                  type="button"
                  class="btn btn-xs join-item"
                  x-bind:class="rangeBtnClass24h"
                  x-on:click="setHistoryRange24h"
                >
                  24h
                </button>
                <button
                  type="button"
                  class="btn btn-xs join-item"
                  x-bind:class="rangeBtnClass7d"
                  x-on:click="setHistoryRange7d"
                >
                  7d
                </button>
              </div>
              <button
                type="button"
                class="btn btn-xs btn-ghost"
                x-on:click="closeChart"
              >
                ✕
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Temperature Card */}
            <div class="card bg-base-100 border border-base-content/10 p-3 flex flex-col gap-2">
              <div class="flex items-baseline justify-between">
                <span class="text-xs uppercase tracking-wider opacity-70">Temperatur</span>
                <span class="text-lg font-bold font-mono text-warning" x-text="tempCurrentLabel" />
              </div>
              <div class="text-xs font-mono opacity-60 flex justify-between">
                <span x-text="tempMinMaxLabel" />
                <span x-text="chartTimeSpanLabel" />
              </div>
              <div class="w-full h-36 bg-base-200/60 rounded p-1 flex items-center justify-center">
                <span class="text-xs opacity-50" x-show="hasNoTempPoints">Noch keine Verlaufsdaten</span>
                <svg viewBox="0 0 320 110" class="w-full h-full overflow-visible" x-show="hasTempPoints">
                  <path x-bind:d="tempAreaPath" fill="currentColor" class="text-warning/15" />
                  <path x-bind:d="tempLinePath" fill="none" stroke="currentColor" stroke-width="2.2" class="text-warning" />
                </svg>
              </div>
            </div>

            {/* Humidity Card */}
            <div class="card bg-base-100 border border-base-content/10 p-3 flex flex-col gap-2">
              <div class="flex items-baseline justify-between">
                <span class="text-xs uppercase tracking-wider opacity-70">Luftfeuchtigkeit</span>
                <span class="text-lg font-bold font-mono text-info" x-text="humCurrentLabel" />
              </div>
              <div class="text-xs font-mono opacity-60 flex justify-between">
                <span x-text="humMinMaxLabel" />
                <span x-text="chartTimeSpanLabel" />
              </div>
              <div class="w-full h-36 bg-base-200/60 rounded p-1 flex items-center justify-center">
                <span class="text-xs opacity-50" x-show="hasNoHumPoints">Noch keine Verlaufsdaten</span>
                <svg viewBox="0 0 320 110" class="w-full h-full overflow-visible" x-show="hasHumPoints">
                  <path x-bind:d="humAreaPath" fill="currentColor" class="text-info/15" />
                  <path x-bind:d="humLinePath" fill="none" stroke="currentColor" stroke-width="2.2" class="text-info" />
                </svg>
              </div>
            </div>
          </div>
        </section>

        {/* Devices */}
        <section class="card bg-base-200 border border-base-content/10 p-4 flex flex-col gap-3">
          <h2 class="font-semibold text-sm uppercase tracking-wider opacity-80">Geräte</h2>
          <div class="text-sm opacity-60" x-show="hasNoDevices">
            Noch keine Zigbee-Geräte gepairt. Klicke oben auf „Anlernen (60s)“, sobald der SLZB-06U verbunden ist.
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3" x-show="hasDevices">
            <template x-for="device in devices" x-bind:key="device.ieeeAddr">
              <div class="card bg-base-100 border border-base-content/10 p-3 flex flex-col gap-2">
                <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-semibold text-sm" x-text="device.friendlyName" />
                      <span class="badge badge-xs badge-ghost" x-show="device.room" x-text="device.room" />
                    </div>
                    <div class="text-xs font-mono opacity-60 break-all" x-text="deviceSubtitle(device)" />
                  </div>
                  <div class="flex flex-wrap gap-1 shrink-0">
                    <button
                      type="button"
                      class="btn btn-xs"
                      x-bind:class="chartBtnClass(device)"
                      x-on:click="toggleChart(device)"
                    >
                      Verlauf
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-ghost"
                      x-on:click="startEditDevice(device)"
                    >
                      Umbenennen
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-outline btn-success"
                      x-on:click="turnOn(device)"
                    >
                      An
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-outline"
                      x-on:click="requestTurnOff(device)"
                    >
                      Aus
                    </button>
                  </div>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2 bg-base-200 rounded p-2"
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
                  <button
                    type="button"
                    class="btn btn-xs btn-ghost"
                    x-on:click="cancelEdit"
                  >
                    Abbrechen
                  </button>
                </div>
                <div class="text-xs font-mono bg-base-200 rounded px-2.5 py-1.5 flex flex-wrap gap-3" x-text="formatDeviceSummary(device)" />
              </div>
            </template>
          </div>
        </section>

        {/* Live Events */}
        <section class="card bg-base-200 border border-base-content/10 p-4 flex flex-col gap-3">
          <h2 class="font-semibold text-sm uppercase tracking-wider opacity-80">Letzte Events</h2>
          <div class="text-sm opacity-60" x-show="hasNoEvents">Keine Events vorhanden.</div>
          <div class="flex flex-col gap-1.5 max-h-80 overflow-y-auto" x-show="hasEvents">
            <template x-for="ev in events" x-bind:key="ev.id">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs bg-base-100 rounded px-3 py-2 border border-base-content/5">
                <div class="flex items-center gap-2">
                  <span class="badge badge-xs badge-outline font-mono" x-text="ev.type" />
                  <span class="font-semibold" x-text="ev.friendlyName" />
                  <span class="font-mono opacity-75" x-text="formatJson(ev.metrics)" />
                </div>
                <span class="font-mono opacity-50" x-text="formatTime(ev.ts)" />
              </div>
            </template>
          </div>
        </section>
        {/* Confirm Turn-Off Modal */}
        <div
          class="modal"
          x-bind:class="confirmModalClass"
          x-show="hasConfirmOffDevice"
          style="display: none;"
        >
          <div class="modal-box max-w-sm">
            <h3 class="font-bold text-base">Gerät ausschalten?</h3>
            <p class="py-3 text-sm opacity-80" x-text="confirmOffMessage" />
            <div class="modal-action">
              <button type="button" class="btn btn-sm btn-ghost" x-on:click="cancelTurnOff">Abbrechen</button>
              <button
                type="button"
                class="btn btn-sm btn-error"
                x-bind:disabled="busy"
                x-on:click="confirmTurnOff"
              >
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
