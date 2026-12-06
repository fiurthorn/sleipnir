/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerThemeStore } from "@sleipnir/client";
import type { AlpineInstance } from "@sleipnir/client";

type HistoryRange = "1h" | "6h" | "24h" | "7d";

interface HubStatus {
  zigbee: {
    connected: boolean;
    connecting: boolean;
    host: string;
    port: number;
    adapter: string;
    permitJoinRemaining: number;
    lastError: string | null;
  };
  influx: {
    enabled: boolean;
    url: string;
    bucket: string;
    writtenCount: number;
    failedCount: number;
    lastError: string | null;
  };
  matter: {
    enabled: boolean;
    running: boolean;
    commissioned: boolean;
    vendorId: string;
    productId: string;
    port: number;
    qrPairingCode: string | null;
    manualPairingCode: string | null;
    qrDataUrl: string | null;
    bridgedCount: number;
    lastError: string | null;
  };
  deviceCount: number;
}

interface ZigbeeDeviceInfo {
  ieeeAddr: string;
  friendlyName: string;
  room: string;
  vendor: string;
  modelId: string;
  state: Record<string, unknown>;
}

interface TelemetryEvent {
  id: string;
  ts: string;
  ieeeAddr: string;
  friendlyName: string;
  type: string;
  metrics: Record<string, unknown>;
}

interface HistoryPoint {
  ts: string;
  temperature?: number;
  humidity?: number;
}

interface AlpineThemeStore {
  mode: "dark" | "light";
}

function buildSvgPaths(values: number[]): { line: string; area: string } {
  if (values.length === 0) {
    return { line: "", area: "" };
  }
  const width = 320;
  const height = 100;
  const padY = 8;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const coords = values.map((val, idx) => {
    const x = values.length === 1 ? width / 2 : (idx / (values.length - 1)) * width;
    const y = height - padY - ((val - min) / span) * (height - padY * 2);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  });

  if (coords.length === 1) {
    const { y } = coords[0];
    return {
      line: `M 0 ${y} L ${width} ${y}`,
      area: `M 0 ${y} L ${width} ${y} L ${width} ${height} L 0 ${height} Z`,
    };
  }

  const line = coords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const lastX = coords[coords.length - 1].x;
  const firstX = coords[0].x;
  const area = `${line} L ${lastX} ${height} L ${firstX} ${height} Z`;
  return { line, area };
}

interface HomemateState {
  status: HubStatus;
  devices: ZigbeeDeviceInfo[];
  events: TelemetryEvent[];
  historyPoints: HistoryPoint[];
  historyRange: HistoryRange;
  selectedChartIeee: string | null;
  sseConnected: boolean;
  busy: boolean;
  editingIeee: string | null;
  editName: string;
  editRoom: string;
  confirmOffDevice: ZigbeeDeviceInfo | null;
  showMatterQr: boolean;
  readonly isDark: boolean;
  readonly isLight: boolean;
  readonly sseBadgeClass: string;
  readonly sseLabel: string;
  readonly permitJoinBtnClass: string;
  readonly permitJoinDisabled: boolean;
  readonly permitJoinLabel: string;
  readonly zigbeeBadgeClass: string;
  readonly zigbeeStatusLabel: string;
  readonly zigbeeAddress: string;
  readonly influxBadgeClass: string;
  readonly influxStatusLabel: string;
  readonly influxWrittenLabel: string;
  readonly matterBadgeClass: string;
  readonly matterStatusLabel: string;
  readonly matterPortLabel: string;
  readonly hasMatterQr: boolean;
  readonly matterIdsLabel: string;
  readonly hasNoDevices: boolean;
  readonly hasDevices: boolean;
  readonly hasNoEvents: boolean;
  readonly hasEvents: boolean;
  readonly hasOpenChart: boolean;
  readonly hasConfirmOffDevice: boolean;
  readonly confirmModalClass: string;
  readonly confirmOffMessage: string;
  readonly selectedChartDeviceLabel: string;
  readonly rangeBtnClass1h: string;
  readonly rangeBtnClass6h: string;
  readonly rangeBtnClass24h: string;
  readonly rangeBtnClass7d: string;
  readonly tempValues: number[];
  readonly humValues: number[];
  readonly hasTempPoints: boolean;
  readonly hasNoTempPoints: boolean;
  readonly hasHumPoints: boolean;
  readonly hasNoHumPoints: boolean;
  readonly tempCurrentLabel: string;
  readonly tempMinMaxLabel: string;
  readonly tempLinePath: string;
  readonly tempAreaPath: string;
  readonly humCurrentLabel: string;
  readonly humMinMaxLabel: string;
  readonly humLinePath: string;
  readonly humAreaPath: string;
  readonly chartTimeSpanLabel: string;
  init(): Promise<void>;
  connectSse(): void;
  refresh(): Promise<void>;
  loadHistory(): Promise<void>;
  setHistoryRange(range: HistoryRange): Promise<void>;
  setHistoryRange1h(): Promise<void>;
  setHistoryRange6h(): Promise<void>;
  setHistoryRange24h(): Promise<void>;
  setHistoryRange7d(): Promise<void>;
  togglePermitJoin(): Promise<void>;
  toggleMatterQr(): void;
  toggleChart(device: ZigbeeDeviceInfo): Promise<void>;
  closeChart(): void;
  chartBtnClass(device: ZigbeeDeviceInfo): string;
  isEditing(device: ZigbeeDeviceInfo): boolean;
  startEditDevice(device: ZigbeeDeviceInfo): void;
  cancelEdit(): void;
  saveDeviceMetadata(device: ZigbeeDeviceInfo): Promise<void>;
  turnOn(device: ZigbeeDeviceInfo): Promise<void>;
  requestTurnOff(device: ZigbeeDeviceInfo): void;
  cancelTurnOff(): void;
  confirmTurnOff(): Promise<void>;
  turnOff(device: ZigbeeDeviceInfo): Promise<void>;
  sendCommand(ieeeAddr: string, payload: Record<string, unknown>): Promise<void>;
  deviceSubtitle(device: ZigbeeDeviceInfo): string;
  formatDeviceSummary(device: ZigbeeDeviceInfo): string;
  formatJson(data: Record<string, unknown>): string;
  formatTime(iso: string): string;
}

document.addEventListener("alpine:init", () => {
  const Alpine = (globalThis as unknown as {
    Alpine: AlpineInstance & { store(name: string): AlpineThemeStore };
  }).Alpine;
  registerThemeStore(Alpine);
  registerDialogSystem(Alpine);
  registerMateSwitcher(Alpine);

  Alpine.data("homemate", (): HomemateState => ({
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
    historyPoints: [],
    historyRange: "24h",
    selectedChartIeee: null,
    sseConnected: false,
    busy: false,
    editingIeee: null,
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
    get zigbeeBadgeClass(): string {
      if (this.status.zigbee.connected) {
        return "badge-success";
      }
      return this.status.zigbee.connecting ? "badge-warning" : "badge-error";
    },
    get zigbeeStatusLabel(): string {
      if (this.status.zigbee.connected) {
        return "Verbunden";
      }
      return this.status.zigbee.connecting ? "Verbinde..." : "Getrennt";
    },
    get zigbeeAddress(): string {
      return `${this.status.zigbee.host}:${this.status.zigbee.port}`;
    },
    get influxBadgeClass(): string {
      return this.status.influx.enabled ? "badge-info" : "badge-ghost";
    },
    get influxStatusLabel(): string {
      return this.status.influx.enabled ? "Aktiv" : "Deaktiviert";
    },
    get influxWrittenLabel(): string {
      return `${this.status.influx.writtenCount} geschrieben`;
    },
    get matterBadgeClass(): string {
      if (!this.status.matter.enabled) {
        return "badge-ghost";
      }
      if (!this.status.matter.running) {
        return "badge-error";
      }
      return this.status.matter.commissioned ? "badge-success" : "badge-warning";
    },
    get matterStatusLabel(): string {
      if (!this.status.matter.enabled) {
        return "Deaktiviert";
      }
      if (!this.status.matter.running) {
        return "Gestoppt";
      }
      return this.status.matter.commissioned ? "Gekoppelt" : "Bereit";
    },
    get matterPortLabel(): string {
      return `Port ${this.status.matter.port} · ${this.status.matter.bridgedCount} Geräte`;
    },
    get hasMatterQr(): boolean {
      return Boolean(this.status.matter.qrDataUrl);
    },
    get matterIdsLabel(): string {
      return `VID ${this.status.matter.vendorId} · PID ${this.status.matter.productId}`;
    },
    get hasNoDevices(): boolean {
      return this.devices.length === 0;
    },
    get hasDevices(): boolean {
      return this.devices.length > 0;
    },
    get hasNoEvents(): boolean {
      return this.events.length === 0;
    },
    get hasEvents(): boolean {
      return this.events.length > 0;
    },
    get hasOpenChart(): boolean {
      return this.selectedChartIeee !== null;
    },
    get hasConfirmOffDevice(): boolean {
      return this.confirmOffDevice !== null;
    },
    get confirmModalClass(): string {
      return this.confirmOffDevice !== null ? "modal-open" : "";
    },
    get confirmOffMessage(): string {
      if (!this.confirmOffDevice) {
        return "";
      }
      return `Möchtest du „${this.confirmOffDevice.friendlyName}“ wirklich ausschalten?`;
    },
    get selectedChartDeviceLabel(): string {
      const dev = this.devices.find((d) => d.ieeeAddr === this.selectedChartIeee);
      if (!dev) {
        return "";
      }
      return dev.room ? `${dev.friendlyName} (${dev.room})` : dev.friendlyName;
    },
    get rangeBtnClass1h(): string {
      return this.historyRange === "1h" ? "btn-primary" : "btn-ghost";
    },
    get rangeBtnClass6h(): string {
      return this.historyRange === "6h" ? "btn-primary" : "btn-ghost";
    },
    get rangeBtnClass24h(): string {
      return this.historyRange === "24h" ? "btn-primary" : "btn-ghost";
    },
    get rangeBtnClass7d(): string {
      return this.historyRange === "7d" ? "btn-primary" : "btn-ghost";
    },
    get tempValues(): number[] {
      return this.historyPoints.map((p) => p.temperature).filter((v): v is number => typeof v === "number");
    },
    get humValues(): number[] {
      return this.historyPoints.map((p) => p.humidity).filter((v): v is number => typeof v === "number");
    },
    get hasTempPoints(): boolean {
      return this.tempValues.length > 0;
    },
    get hasNoTempPoints(): boolean {
      return this.tempValues.length === 0;
    },
    get hasHumPoints(): boolean {
      return this.humValues.length > 0;
    },
    get hasNoHumPoints(): boolean {
      return this.humValues.length === 0;
    },
    get tempCurrentLabel(): string {
      const vals = this.tempValues;
      if (vals.length === 0) {
        return "– °C";
      }
      return `${vals[vals.length - 1].toFixed(1)} °C`;
    },
    get tempMinMaxLabel(): string {
      const vals = this.tempValues;
      if (vals.length === 0) {
        return "";
      }
      return `Min ${Math.min(...vals).toFixed(1)}° · Max ${Math.max(...vals).toFixed(1)}°`;
    },
    get tempLinePath(): string {
      return buildSvgPaths(this.tempValues).line;
    },
    get tempAreaPath(): string {
      return buildSvgPaths(this.tempValues).area;
    },
    get humCurrentLabel(): string {
      const vals = this.humValues;
      if (vals.length === 0) {
        return "– %";
      }
      return `${vals[vals.length - 1].toFixed(1)} %`;
    },
    get humMinMaxLabel(): string {
      const vals = this.humValues;
      if (vals.length === 0) {
        return "";
      }
      return `Min ${Math.min(...vals).toFixed(1)}% · Max ${Math.max(...vals).toFixed(1)}%`;
    },
    get humLinePath(): string {
      return buildSvgPaths(this.humValues).line;
    },
    get humAreaPath(): string {
      return buildSvgPaths(this.humValues).area;
    },
    get chartTimeSpanLabel(): string {
      if (this.historyPoints.length === 0) {
        return "";
      }
      const first = this.formatTime(this.historyPoints[0].ts);
      const last = this.formatTime(this.historyPoints[this.historyPoints.length - 1].ts);
      return `${first} – ${last}`;
    },

    async init(): Promise<void> {
      await this.refresh();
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
      const [statusRes, devicesRes, eventsRes] = await Promise.all([
        fetch("./api/status"),
        fetch("./api/devices"),
        fetch("./api/events?limit=30"),
      ]);
      if (statusRes.ok) {
        this.status = (await statusRes.json()) as HubStatus;
      }
      if (devicesRes.ok) {
        const d = (await devicesRes.json()) as { devices: ZigbeeDeviceInfo[] };
        this.devices = d.devices;
      }
      if (eventsRes.ok) {
        const e = (await eventsRes.json()) as { events: TelemetryEvent[] };
        this.events = e.events;
      }
    },

    async loadHistory(): Promise<void> {
      if (!this.selectedChartIeee) {
        this.historyPoints = [];
        return;
      }
      const res = await fetch(
        `./api/devices/${encodeURIComponent(this.selectedChartIeee)}/history?range=${encodeURIComponent(this.historyRange)}`,
      );
      if (res.ok) {
        const data = (await res.json()) as { points: HistoryPoint[] };
        this.historyPoints = data.points;
      }
    },

    async setHistoryRange(range: HistoryRange): Promise<void> {
      this.historyRange = range;
      await this.loadHistory();
    },
    async setHistoryRange1h(): Promise<void> {
      await this.setHistoryRange("1h");
    },
    async setHistoryRange6h(): Promise<void> {
      await this.setHistoryRange("6h");
    },
    async setHistoryRange24h(): Promise<void> {
      await this.setHistoryRange("24h");
    },
    async setHistoryRange7d(): Promise<void> {
      await this.setHistoryRange("7d");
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

    async toggleChart(device: ZigbeeDeviceInfo): Promise<void> {
      if (this.selectedChartIeee === device.ieeeAddr) {
        this.closeChart();
        return;
      }
      this.selectedChartIeee = device.ieeeAddr;
      await this.loadHistory();
    },

    closeChart(): void {
      this.selectedChartIeee = null;
      this.historyPoints = [];
    },

    chartBtnClass(device: ZigbeeDeviceInfo): string {
      return this.selectedChartIeee === device.ieeeAddr ? "btn-primary" : "btn-ghost";
    },

    isEditing(device: ZigbeeDeviceInfo): boolean {
      return this.editingIeee === device.ieeeAddr;
    },

    startEditDevice(device: ZigbeeDeviceInfo): void {
      this.editingIeee = device.ieeeAddr;
      this.editName = device.friendlyName;
      this.editRoom = device.room ?? "";
    },

    cancelEdit(): void {
      this.editingIeee = null;
    },

    async saveDeviceMetadata(device: ZigbeeDeviceInfo): Promise<void> {
      const friendlyName = this.editName.trim();
      if (!friendlyName) {
        return;
      }
      this.busy = true;
      try {
        const res = await fetch(`./api/devices/${encodeURIComponent(device.ieeeAddr)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            friendlyName,
            room: this.editRoom.trim() || undefined,
          }),
        });
        if (res.ok) {
          this.editingIeee = null;
          await this.refresh();
        }
      } finally {
        this.busy = false;
      }
    },

    async turnOn(device: ZigbeeDeviceInfo): Promise<void> {
      await this.sendCommand(device.ieeeAddr, { state: "ON" });
    },

    requestTurnOff(device: ZigbeeDeviceInfo): void {
      this.confirmOffDevice = device;
    },

    cancelTurnOff(): void {
      this.confirmOffDevice = null;
    },

    async confirmTurnOff(): Promise<void> {
      const target = this.confirmOffDevice;
      this.confirmOffDevice = null;
      if (!target) {
        return;
      }
      await this.turnOff(target);
    },

    async turnOff(device: ZigbeeDeviceInfo): Promise<void> {
      await this.sendCommand(device.ieeeAddr, { state: "OFF" });
    },

    async sendCommand(ieeeAddr: string, payload: Record<string, unknown>): Promise<void> {
      this.busy = true;
      try {
        await fetch(`./api/devices/${encodeURIComponent(ieeeAddr)}/command`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        await this.refresh();
      } finally {
        this.busy = false;
      }
    },

    deviceSubtitle(device: ZigbeeDeviceInfo): string {
      return `${device.vendor} · ${device.modelId} · ${device.ieeeAddr}`;
    },

    formatDeviceSummary(device: ZigbeeDeviceInfo): string {
      const s = device.state ?? {};
      const parts: string[] = [];
      if (typeof s.temperature === "number") {
        parts.push(`🌡 ${s.temperature.toFixed(1)} °C`);
      }
      if (typeof s.humidity === "number") {
        parts.push(`💧 ${s.humidity.toFixed(1)} %`);
      }
      if (typeof s.state === "string") {
        parts.push(`⚡ ${s.state}`);
      }
      if (typeof s.brightness === "number") {
        parts.push(`☀ ${Math.round((s.brightness / 254) * 100)} %`);
      }
      if (typeof s.battery === "number") {
        parts.push(`🔋 ${s.battery} %`);
      }
      if (typeof s.linkquality === "number") {
        parts.push(`📶 LQI ${s.linkquality}`);
      }
      return parts.length > 0 ? parts.join("   ·   ") : "Warte auf ersten Messwert …";
    },

    formatJson(data: Record<string, unknown>): string {
      return JSON.stringify(data);
    },

    formatTime(iso: string): string {
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("de-DE");
    },
  }));
});
