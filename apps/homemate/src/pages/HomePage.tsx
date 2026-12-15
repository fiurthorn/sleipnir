/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { LOGO_WORDMARK, LOGO_WORDMARK_LIGHT, MateSwitcher, ThemeToggle } from "@sleipnir/core";
import { ClimateTab } from "./components/ClimateTab.tsx";
import { DeviceHistoryModal } from "./components/DeviceHistoryModal.tsx";
import { DevicesTab } from "./components/DevicesTab.tsx";
import { ConfirmTurnOffModal, MatterQrModal } from "./components/HomeModals.tsx";
import { RulesTab } from "./components/RulesTab.tsx";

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

        <ClimateTab />
        <DevicesTab />
        <RulesTab />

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

        <DeviceHistoryModal />
        <MatterQrModal />
        <ConfirmTurnOffModal />
      </div>
    </div>
  );
};
