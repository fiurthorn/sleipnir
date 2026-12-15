/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerThemeStore } from "@sleipnir/client";
import { createHistoryChartMethods } from "./charts.ts";
import { createClimateMethods } from "./climate.ts";
import { createDevicesMethods } from "./devices.ts";
import { createRulesMethods } from "./rules.ts";
import {
  type ActiveTab,
  type ClimateField,
  type HistoryRange,
  type HomemateAlpine,
  type HomemateState,
  type HubStatus,
  mergeDescriptors,
  type RuleDefinition,
  type TelemetryEvent,
  type ZigbeeDeviceInfo,
} from "./types.ts";

document.addEventListener("alpine:init", () => {
  const Alpine = (globalThis as unknown as { Alpine: HomemateAlpine }).Alpine;
  registerThemeStore(Alpine);
  registerDialogSystem(Alpine);
  registerMateSwitcher(Alpine);

  Alpine.data("homemate", (): HomemateState =>
    mergeDescriptors<HomemateState>(
      {
        status: {
          zigbee: {
            connected: false,
            connecting: false,
            host: "",
            port: 6638,
            adapter: "zstack",
            permitJoinRemaining: 0,
            lastError: null,
          },
          influx: {
            enabled: false,
            url: "",
            bucket: "",
            writtenCount: 0,
            failedCount: 0,
            lastError: null,
          },
          matter: {
            enabled: false,
            running: false,
            commissioned: false,
            vendorId: "0xFFF1",
            productId: "0x8000",
            port: 5540,
            qrPairingCode: null,
            manualPairingCode: null,
            qrDataUrl: null,
            bridgedCount: 0,
            lastError: null,
          },
          deviceCount: 0,
        },
        devices: [],
        events: [],
        rules: [],
        activeTab: Alpine.$persist<ActiveTab>("devices").as("homemate_active_tab_v1"),
        ruleFilterIeee: Alpine.$persist<string | null>(null).as("homemate_rule_filter_ieee_v1"),
        editingRuleId: null,
        editingRuleEnabled: true,
        newRuleName: "",
        newRuleIeee: "",
        newRuleLogic: "any",
        newRuleConditions: [{ key: "c1", field: "temperature", op: "gt", value: "23" }],
        newRuleActions: [{ key: "a1", type: "eventmate", severity: "error", title: "", ieee: "", state: "ON" }],
        newRuleCooldown: "30",
        historyPoints: [],
        historyRange: Alpine.$persist<HistoryRange>("24h").as("homemate_history_range_v1"),
        climateSeries: [],
        climateRange: Alpine.$persist<HistoryRange>("24h").as("homemate_climate_range_v1"),
        climateField: Alpine.$persist<ClimateField>("temperature").as("homemate_climate_field_v1"),
        climateHiddenIeees: Alpine.$persist<string[]>([]).as("homemate_climate_hidden_ieees_v1"),
        climateHoverX: null,
        climateHoverTs: null,
        hoveredClimateIeee: null,
        hoveredClimateChartIeee: null,
        climateLoading: false,
        selectedChartIeee: Alpine.$persist<string | null>(null).as("homemate_selected_chart_ieee_v1"),
        tempHoverPoint: null,
        humHoverPoint: null,
        pressureHoverPoint: null,
        occupancyHoverX: null,
        occupancyHoverLabel: "",
        sseConnected: false,
        busy: false,
        deviceFilter: Alpine.$persist("").as("homemate_device_filter_v1"),
        editingIeee: null,
        copiedIeee: null,
        editName: "",
        editRoom: "",
        confirmOffDevice: null,
        showMatterQr: false,

        get isDark(): boolean {
          return Alpine.store("theme")?.mode === "dark";
        },
        get isLight(): boolean {
          return Alpine.store("theme")?.mode !== "dark";
        },
        get sseBadgeClass(): string {
          return this.sseConnected ? "badge-success badge-outline" : "badge-ghost";
        },
        get sseLabel(): string {
          return this.sseConnected ? "Live" : "Polling";
        },
        get permitJoinBtnClass(): string {
          return this.status.zigbee.permitJoinRemaining > 0 ? "btn-warning" : "btn-primary";
        },
        get permitJoinDisabled(): boolean {
          return !this.status.zigbee.connected || this.busy;
        },
        get permitJoinLabel(): string {
          return this.status.zigbee.permitJoinRemaining > 0 ? `Anlernen (${this.status.zigbee.permitJoinRemaining}s)` : "Anlernen (60s)";
        },
        get zigbeeDotClass(): string {
          if (this.status.zigbee.connected) return "bg-success";
          return this.status.zigbee.connecting ? "bg-warning animate-pulse" : "bg-error";
        },
        get zigbeeStatusLabel(): string {
          if (this.status.zigbee.connected) return "Verbunden";
          return this.status.zigbee.connecting ? "Verbinde …" : "Getrennt";
        },
        get zigbeeAddress(): string {
          if (!this.status.zigbee.host) return "";
          return `${this.status.zigbee.host}:${this.status.zigbee.port}`;
        },
        get influxDotClass(): string {
          return this.status.influx.enabled ? "bg-info" : "bg-base-content/30";
        },
        get influxStatusLabel(): string {
          return this.status.influx.enabled ? "Aktiv" : "Aus";
        },
        get influxWrittenLabel(): string {
          return `${this.status.influx.writtenCount} Punkte`;
        },
        get matterDotClass(): string {
          if (!this.status.matter.enabled) return "bg-base-content/30";
          if (!this.status.matter.running) return "bg-error";
          return this.status.matter.commissioned ? "bg-success" : "bg-warning";
        },
        get matterStatusLabel(): string {
          if (!this.status.matter.enabled) return "Aus";
          if (!this.status.matter.running) return "Gestoppt";
          return this.status.matter.commissioned ? "Gekoppelt" : "Bereit";
        },
        get matterPortLabel(): string {
          return `Port ${this.status.matter.port} · ${this.status.matter.bridgedCount} gebrückt`;
        },
        get hasMatterQr(): boolean {
          return Boolean(this.status.matter.qrDataUrl);
        },
        get matterModalClass(): string {
          return this.showMatterQr ? "modal-open" : "";
        },
        get matterIdsLabel(): string {
          return `VID ${this.status.matter.vendorId} · PID ${this.status.matter.productId}`;
        },
        get devicesCountLabel(): string {
          return this.devices.length === 1 ? "1 Gerät" : `${this.devices.length} Geräte`;
        },
        get hasSystemError(): boolean {
          return Boolean(this.status.zigbee.lastError || this.status.influx.lastError || this.status.matter.lastError);
        },
        get systemErrorText(): string {
          const errs: string[] = [];
          if (this.status.zigbee.lastError) errs.push(`Zigbee: ${this.status.zigbee.lastError}`);
          if (this.status.influx.lastError) errs.push(`InfluxDB: ${this.status.influx.lastError}`);
          if (this.status.matter.lastError) errs.push(`Matter: ${this.status.matter.lastError}`);
          return errs.join(" · ");
        },
        get isTabDevices(): boolean {
          return this.activeTab === "devices";
        },
        get isTabClimate(): boolean {
          return this.activeTab === "climate";
        },
        get isTabRules(): boolean {
          return this.activeTab === "rules";
        },
        get isTabEvents(): boolean {
          return this.activeTab === "events";
        },
        get tabDevicesClass(): string {
          return this.activeTab === "devices" ? "tab-active" : "";
        },
        get tabClimateClass(): string {
          return this.activeTab === "climate" ? "tab-active" : "";
        },
        get tabRulesClass(): string {
          return this.activeTab === "rules" ? "tab-active" : "";
        },
        get tabEventsClass(): string {
          return this.activeTab === "events" ? "tab-active" : "";
        },
        get eventsTabLabel(): string {
          return `Events (${this.events.length})`;
        },
        get hasNoEvents(): boolean {
          return this.events.length === 0;
        },
        get hasEvents(): boolean {
          return this.events.length > 0;
        },

        async init(): Promise<void> {
          await this.refresh();
          if (this.activeTab === "climate") {
            void this.loadClimateHistory();
          }
          if (this.selectedChartIeee) {
            void this.loadHistory();
          }
          this.connectSse();
          setInterval(() => {
            if (!this.sseConnected || this.status.zigbee.permitJoinRemaining > 0) {
              void this.refresh();
            }
          }, 3000);
        },

        connectSse(): void {
          const es = new EventSource("./api/events/stream");
          es.addEventListener("snapshot", (ev: MessageEvent<string>) => {
            this.sseConnected = true;
            const data = JSON.parse(ev.data) as { status: HubStatus; devices: ZigbeeDeviceInfo[]; events: TelemetryEvent[] };
            this.status = data.status;
            this.devices = data.devices;
            this.events = data.events;
          });
          es.addEventListener("telemetry", (ev: MessageEvent<string>) => {
            const event = JSON.parse(ev.data) as TelemetryEvent;
            this.events.unshift(event);
            if (this.events.length > 50) {
              this.events.length = 50;
            }
            void this.refresh();
            if (event.ieeeAddr === this.selectedChartIeee) {
              void this.loadHistory();
            }
          });
          es.onerror = () => {
            this.sseConnected = false;
          };
        },

        async refresh(): Promise<void> {
          const [statusRes, devicesRes, eventsRes, rulesRes] = await Promise.all([
            fetch("./api/status"),
            fetch("./api/devices"),
            fetch("./api/events?limit=30"),
            fetch("./api/rules"),
          ]);
          if (statusRes.ok) {
            this.status = (await statusRes.json()) as HubStatus;
          }
          if (devicesRes.ok) {
            const d = (await devicesRes.json()) as { devices: ZigbeeDeviceInfo[] };
            this.devices = d.devices;
            if (!this.newRuleIeee && d.devices.length > 0) {
              this.newRuleIeee = d.devices[0].ieeeAddr;
            }
          }
          if (eventsRes.ok) {
            const e = (await eventsRes.json()) as { events: TelemetryEvent[] };
            this.events = e.events;
          }
          if (rulesRes.ok) {
            const r = (await rulesRes.json()) as { rules: RuleDefinition[] };
            this.rules = r.rules;
          }
        },

        setTabDevices(): void {
          this.activeTab = "devices";
        },
        setTabClimate(): void {
          this.activeTab = "climate";
          void this.loadClimateHistory();
        },
        setTabRules(): void {
          this.activeTab = "rules";
        },
        setTabEvents(): void {
          this.activeTab = "events";
        },

        async togglePermitJoin(): Promise<void> {
          this.busy = true;
          try {
            const seconds = this.status.zigbee.permitJoinRemaining > 0 ? 0 : 60;
            await fetch("./api/permit-join", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ seconds }),
            });
            await this.refresh();
          } finally {
            this.busy = false;
          }
        },

        toggleMatterQr(): void {
          this.showMatterQr = !this.showMatterQr;
        },
        closeMatterQr(): void {
          this.showMatterQr = false;
        },

        formatJson(data: Record<string, unknown>): string {
          return JSON.stringify(data);
        },

        formatTime(iso: string): string {
          const d = new Date(iso);
          return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("de-DE");
        },
      } as Partial<HomemateState> & ThisType<HomemateState>,
      createClimateMethods(),
      createHistoryChartMethods(),
      createRulesMethods(),
      createDevicesMethods(),
    ));
});
