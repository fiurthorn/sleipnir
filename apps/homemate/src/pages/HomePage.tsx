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
      <MateSwitcher />

      <div x-data="homemate" class="max-w-5xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-5 flex-1">
        <header class="flex flex-wrap justify-between items-center gap-3 border-b border-base-content/15 pb-4">
          <div class="flex items-center gap-2.5">
            <img
              src={LOGO_WORDMARK}
              alt="fiurthorn"
              class="h-7 sm:h-8 w-auto"
              x-show="$store.theme.mode === 'dark'"
              style="display: none;"
            />
            <img
              src={LOGO_WORDMARK_LIGHT}
              alt="fiurthorn"
              class="h-7 sm:h-8 w-auto"
              x-show="$store.theme.mode !== 'dark'"
            />
            <span class="badge badge-primary badge-outline font-mono text-xs">Homemate</span>
            <span
              class="badge badge-xs font-mono"
              x-bind:class="sseConnected ? 'badge-success badge-outline' : 'badge-ghost'"
              x-text="sseConnected ? 'Live' : 'Polling'"
            />
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="btn btn-xs sm:btn-sm"
              x-bind:class="status.zigbee.permitJoinRemaining > 0 ? 'btn-warning' : 'btn-primary'"
              x-bind:disabled="!status.zigbee.connected || busy"
              x-on:click="togglePermitJoin()"
            >
              <span x-text="status.zigbee.permitJoinRemaining > 0 ? 'Anlernen (' + status.zigbee.permitJoinRemaining + 's)' : 'Anlernen (60s)'" />
            </button>
            <button
              type="button"
              class="btn btn-xs sm:btn-sm btn-ghost"
              x-on:click="refresh()"
            >
              Aktualisieren
            </button>
            <ThemeToggle />
          </div>
        </header>

        {/* Status Cards */}
        <section class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="card bg-base-200 border border-base-content/10 p-4">
            <div class="text-xs opacity-60 uppercase tracking-wider">Zigbee Hub (SLZB-06U)</div>
            <div class="mt-1 flex items-center gap-2">
              <span
                class="badge badge-sm"
                x-bind:class="status.zigbee.connected ? 'badge-success' : (status.zigbee.connecting ? 'badge-warning' : 'badge-error')"
                x-text="status.zigbee.connected ? 'Verbunden' : (status.zigbee.connecting ? 'Verbinde...' : 'Getrennt')"
              />
              <span class="font-mono text-xs opacity-75" x-text="status.zigbee.host + ':' + status.zigbee.port" />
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
                x-bind:class="status.influx.enabled ? 'badge-info' : 'badge-ghost'"
                x-text="status.influx.enabled ? 'Aktiv' : 'Deaktiviert'"
              />
              <span class="font-mono text-xs opacity-75" x-text="status.influx.writtenCount + ' geschrieben'" />
            </div>
            <div
              class="text-xs text-error mt-1 font-mono break-all"
              x-show="status.influx.lastError"
              x-text="status.influx.lastError"
            />
          </div>

          <div class="card bg-base-200 border border-base-content/10 p-4">
            <div class="text-xs opacity-60 uppercase tracking-wider">Gepairte Geräte</div>
            <div class="mt-1 text-2xl font-bold font-mono" x-text="devices.length" />
          </div>
        </section>

        {/* Devices */}
        <section class="card bg-base-200 border border-base-content/10 p-4 flex flex-col gap-3">
          <h2 class="font-semibold text-sm uppercase tracking-wider opacity-80">Geräte</h2>
          <div class="text-sm opacity-60" x-show="devices.length === 0">
            Noch keine Zigbee-Geräte gepairt. Klicke oben auf „Anlernen (60s)“, sobald der SLZB-06U verbunden ist.
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3" x-show="devices.length > 0">
            <template x-for="device in devices" x-bind:key="device.ieeeAddr">
              <div class="card bg-base-100 border border-base-content/10 p-3 flex flex-col gap-2">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="font-semibold text-sm" x-text="device.friendlyName" />
                    <div class="text-xs font-mono opacity-60" x-text="device.vendor + ' · ' + device.modelId + ' · ' + device.ieeeAddr" />
                  </div>
                  <div class="flex gap-1">
                    <button
                      type="button"
                      class="btn btn-xs btn-outline btn-success"
                      x-on:click="sendCommand(device.ieeeAddr, { state: 'ON' })"
                    >
                      An
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-outline"
                      x-on:click="sendCommand(device.ieeeAddr, { state: 'OFF' })"
                    >
                      Aus
                    </button>
                  </div>
                </div>
                <div class="text-xs font-mono bg-base-200 rounded p-2 overflow-x-auto" x-text="JSON.stringify(device.state)" />
              </div>
            </template>
          </div>
        </section>

        {/* Live Events */}
        <section class="card bg-base-200 border border-base-content/10 p-4 flex flex-col gap-3">
          <h2 class="font-semibold text-sm uppercase tracking-wider opacity-80">Letzte Events</h2>
          <div class="text-sm opacity-60" x-show="events.length === 0">Keine Events vorhanden.</div>
          <div class="flex flex-col gap-1.5 max-h-80 overflow-y-auto" x-show="events.length > 0">
            <template x-for="ev in events" x-bind:key="ev.id">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs bg-base-100 rounded px-3 py-2 border border-base-content/5">
                <div class="flex items-center gap-2">
                  <span class="badge badge-xs badge-outline font-mono" x-text="ev.type" />
                  <span class="font-semibold" x-text="ev.friendlyName" />
                  <span class="font-mono opacity-75" x-text="JSON.stringify(ev.metrics)" />
                </div>
                <span class="font-mono opacity-50" x-text="formatTime(ev.ts)" />
              </div>
            </template>
          </div>
        </section>
      </div>
    </div>
  );
};
