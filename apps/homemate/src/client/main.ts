/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerThemeStore } from "@sleipnir/client";
import type { AlpineInstance } from "@sleipnir/client";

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
  deviceCount: number;
}

interface ZigbeeDeviceInfo {
  ieeeAddr: string;
  friendlyName: string;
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

interface HomemateState {
  status: HubStatus;
  devices: ZigbeeDeviceInfo[];
  events: TelemetryEvent[];
  sseConnected: boolean;
  busy: boolean;
  init(): Promise<void>;
  connectSse(): void;
  refresh(): Promise<void>;
  togglePermitJoin(): Promise<void>;
  sendCommand(ieeeAddr: string, payload: Record<string, unknown>): Promise<void>;
  formatTime(iso: string): string;
}

document.addEventListener("alpine:init", () => {
  const Alpine = (globalThis as unknown as { Alpine: AlpineInstance }).Alpine;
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
      deviceCount: 0,
    },
    devices: [],
    events: [],
    sseConnected: false,
    busy: false,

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

    formatTime(iso: string): string {
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("de-DE");
    },
  }));
});
