/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Controller } from "zigbee-herdsman";
import zhc from "zigbee-herdsman-converters";
import type {
  ClimateField,
  ClimateSeries,
  DeviceCommand,
  DeviceMetadata,
  DeviceMetadataInput,
  EventSink,
  HistoryPoint,
  HistoryRange,
  HubStatus,
  MetricValue,
  RuleDefinition,
  TelemetryEvent,
  ZigbeeDeviceInfo,
} from "../domain/types.ts";
import { getEventmateConfig, getInfluxConfig, getMatterConfig, getZigbeeConfig, type ZigbeeConfig } from "./config.ts";
import { DeviceConfigStore, DeviceStateStore } from "./devices.ts";
import { InfluxDbSink } from "./influx.ts";
import { HomemateMatterBridge } from "./matter.ts";
import { RuleEngine } from "./rules.ts";

const MAX_EVENT_HISTORY = 100;
const RECONNECT_DELAY_MS = 10_000;

interface HerdsmanEndpoint {
  ID: number;
  command(clusterKey: string, commandKey: string, payload: Record<string, unknown>): Promise<unknown>;
}

interface HerdsmanDevice {
  ieeeAddr: string;
  type: string;
  manufacturerName?: string;
  modelID?: string;
  powerSource?: string;
  interviewCompleted: boolean;
  lastSeen?: number;
  endpoints: HerdsmanEndpoint[];
  getEndpoint(id: number): HerdsmanEndpoint | undefined;
}

interface HerdsmanMessagePayload {
  type: string;
  device: HerdsmanDevice;
  endpoint: HerdsmanEndpoint;
  data: Record<string, unknown>;
  linkquality?: number;
  cluster: string;
}

interface ConverterDefinition {
  vendor?: string;
  model?: string;
  fromZigbee?: Array<{
    cluster: string;
    type: string | string[];
    convert: (
      model: ConverterDefinition,
      msg: HerdsmanMessagePayload,
      publish: (payload: Record<string, unknown>) => void,
      options: Record<string, unknown>,
      meta: Record<string, unknown>,
    ) => Record<string, unknown> | undefined;
  }>;
  toZigbee?: Array<{
    key: string[];
    convertSet?: (
      entity: HerdsmanEndpoint,
      key: string,
      value: unknown,
      meta: { state: Record<string, unknown>; message: Record<string, unknown>; device: HerdsmanDevice },
    ) => Promise<{ state?: Record<string, unknown> } | undefined>;
  }>;
}

function isMetricValue(value: unknown): value is MetricValue {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function extractMetrics(payload: Record<string, unknown>, linkquality?: number): Record<string, MetricValue> {
  const metrics: Record<string, MetricValue> = {};
  for (const [key, val] of Object.entries(payload)) {
    if (isMetricValue(val)) {
      metrics[key] = val;
    }
  }
  if (typeof linkquality === "number" && Number.isFinite(linkquality)) {
    metrics.linkquality = linkquality;
  }
  return metrics;
}

function calcDewPoint(tempC: number, humidityPct: number): number | null {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidityPct) || humidityPct <= 0 || humidityPct > 100) {
    return null;
  }
  const a = 17.62;
  const b = 243.12;
  const gamma = Math.log(humidityPct / 100) + (a * tempC) / (b + tempC);
  const denom = a - gamma;
  if (Math.abs(denom) < 1e-6) {
    return null;
  }
  return Math.round(((b * gamma) / denom) * 100) / 100;
}

export class HomemateZigbeeService {
  private controller: Controller | null = null;
  private connected = false;
  private connecting = false;
  private lastError: string | null = null;
  private permitJoinRemaining = 0;
  private permitJoinTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private shuttingDown = false;

  private readonly events: TelemetryEvent[] = [];
  private readonly deviceStates = new Map<string, Record<string, MetricValue>>();
  private readonly sseListeners = new Set<(event: TelemetryEvent) => void>();

  private matterBridge: HomemateMatterBridge | null = null;

  constructor(
    private readonly config: ZigbeeConfig,
    private readonly sink: InfluxDbSink,
    private readonly deviceStore: DeviceConfigStore,
    private readonly stateStore: DeviceStateStore,
    private readonly ruleEngine: RuleEngine,
  ) {}

  attachMatterBridge(bridge: HomemateMatterBridge): void {
    this.matterBridge = bridge;
  }

  async start(): Promise<void> {
    if (this.connected || this.connecting) {
      return;
    }
    this.shuttingDown = false;
    this.connecting = true;
    this.lastError = null;

    try {
      await Deno.mkdir(this.config.dataDir, { recursive: true });
      await this.deviceStore.load();
      await this.ruleEngine.load();
      const loadedStates = await this.stateStore.load();
      for (const [ieee, st] of loadedStates.entries()) {
        this.deviceStates.set(ieee, st);
      }
      const databasePath = `${this.config.dataDir}/zigbee.db`;
      const backupPath = `${this.config.dataDir}/coordinator_backup.json`;

      const controller = new Controller({
        network: {
          panID: 0x1a62,
          channelList: [20],
        },
        transport: {
          path: `tcp://${this.config.host}:${this.config.port}`,
          baudRate: this.config.baudRate,
          adapter: this.config.adapter,
        },
        adapter: {
          disableLED: false,
        },
        databasePath,
        databaseBackupPath: backupPath,
        backupPath,
        acceptJoiningDeviceHandler: () => Promise.resolve(true),
      });

      this.attachListeners(controller);
      await controller.start();

      this.controller = controller;
      this.connected = true;
      this.connecting = false;
      this.lastError = null;

      await this.matterBridge?.start(this.listDevices());

      await this.recordEvent({
        ieeeAddr: "coordinator",
        friendlyName: "SLZB-06U",
        modelId: this.config.adapter,
        vendor: "SMLIGHT",
        type: "system",
        metrics: { status: "connected" },
      });
    } catch (error) {
      this.connecting = false;
      this.connected = false;
      this.lastError = error instanceof Error ? error.message : String(error);
      console.error(`[Homemate] Zigbee-Verbindung fehlgeschlagen (${this.config.host}:${this.config.port}):`, this.lastError);
      this.scheduleReconnect();
    }
  }

  async stop(): Promise<void> {
    this.shuttingDown = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.permitJoinTimer !== null) {
      clearInterval(this.permitJoinTimer);
      this.permitJoinTimer = null;
    }
    if (!this.controller) {
      await this.matterBridge?.stop();
      return;
    }
    try {
      await this.matterBridge?.stop();
      await this.controller.stop();
    } catch (error) {
      console.warn("[Homemate] Fehler beim Stoppen des Controllers:", error);
    } finally {
      this.controller = null;
      this.connected = false;
      this.connecting = false;
    }
  }

  private scheduleReconnect(): void {
    if (this.shuttingDown || this.reconnectTimer !== null || !this.config.autoConnect) {
      return;
    }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.start();
    }, RECONNECT_DELAY_MS);
  }

  private attachListeners(controller: Controller): void {
    const emitter = controller as unknown as {
      on(event: string, listener: (payload: unknown) => void): void;
    };

    emitter.on("adapterDisconnected", () => {
      this.connected = false;
      this.lastError = "Adapter disconnected";
      void this.recordEvent({
        ieeeAddr: "coordinator",
        friendlyName: "SLZB-06U",
        modelId: this.config.adapter,
        vendor: "SMLIGHT",
        type: "system",
        metrics: { status: "disconnected" },
      });
      this.scheduleReconnect();
    });

    emitter.on("deviceJoined", (raw: unknown) => {
      const data = raw as { device?: HerdsmanDevice };
      if (!data.device) {
        return;
      }
      void this.recordEvent({
        ieeeAddr: data.device.ieeeAddr,
        friendlyName: this.getFriendlyName(data.device),
        modelId: data.device.modelID ?? "unknown",
        vendor: data.device.manufacturerName ?? "unknown",
        type: "joined",
        metrics: { joined: true },
      });
    });

    emitter.on("deviceInterview", (raw: unknown) => {
      const data = raw as { status?: string; device?: HerdsmanDevice };
      if (!data.device) {
        return;
      }
      void this.recordEvent({
        ieeeAddr: data.device.ieeeAddr,
        friendlyName: this.getFriendlyName(data.device),
        modelId: data.device.modelID ?? "unknown",
        vendor: data.device.manufacturerName ?? "unknown",
        type: "interview",
        metrics: { interview_status: data.status ?? "unknown" },
      });
    });

    emitter.on("message", (raw: unknown) => {
      void this.handleMessage(raw as HerdsmanMessagePayload);
    });
  }

  private async handleMessage(msg: HerdsmanMessagePayload): Promise<void> {
    if (!msg?.device) {
      return;
    }

    const converter = await this.resolveConverter(msg.device);
    const decoded: Record<string, unknown> = {};

    if (converter?.fromZigbee) {
      for (const fz of converter.fromZigbee) {
        const matchesCluster = fz.cluster === msg.cluster;
        const matchesType = Array.isArray(fz.type) ? fz.type.includes(msg.type) : fz.type === msg.type;
        if (!matchesCluster || !matchesType) {
          continue;
        }
        try {
          const result = fz.convert(
            converter,
            msg,
            (extra) => Object.assign(decoded, extra),
            {},
            { state: this.deviceStates.get(msg.device.ieeeAddr) ?? {} },
          );
          if (result) {
            Object.assign(decoded, result);
          }
        } catch {
          // Unbekannte/partielle Converter-Frames ignorieren, Rohdaten bleiben erhalten
        }
      }
    }

    const fallback = Object.keys(decoded).length > 0 ? decoded : msg.data ?? {};
    const metrics = extractMetrics(fallback, msg.linkquality);
    if (Object.keys(metrics).length === 0) {
      return;
    }

    const currentState = this.deviceStates.get(msg.device.ieeeAddr) ?? {};
    this.deviceStates.set(msg.device.ieeeAddr, { ...currentState, ...metrics });
    void this.stateStore.save(this.deviceStates);

    await this.recordEvent({
      ieeeAddr: msg.device.ieeeAddr,
      friendlyName: this.getFriendlyName(msg.device),
      room: this.getRoom(msg.device.ieeeAddr),
      modelId: converter?.model ?? msg.device.modelID ?? "unknown",
      vendor: converter?.vendor ?? msg.device.manufacturerName ?? "unknown",
      type: "telemetry",
      metrics,
    });

    const deviceInfo = this.listDevices().find((d) => d.ieeeAddr === msg.device.ieeeAddr);
    if (deviceInfo) {
      void this.matterBridge?.syncDevice(deviceInfo);
    }
  }

  private async resolveConverter(device: HerdsmanDevice): Promise<ConverterDefinition | null> {
    try {
      const findByDevice = (zhc as unknown as {
        findByDevice: (d: HerdsmanDevice) => Promise<ConverterDefinition | null> | ConverterDefinition | null;
      }).findByDevice;
      return await findByDevice(device);
    } catch {
      return null;
    }
  }

  private getFriendlyName(device: HerdsmanDevice): string {
    return this.deviceStore.get(device.ieeeAddr)?.friendlyName ?? device.modelID ?? device.ieeeAddr;
  }

  private getRoom(ieeeAddr: string): string | undefined {
    return this.deviceStore.get(ieeeAddr)?.room;
  }

  async updateDeviceMetadata(ieeeAddr: string, input: DeviceMetadataInput): Promise<DeviceMetadata> {
    if (this.controller) {
      const ctrl = this.controller as unknown as {
        getDeviceByIeeeAddr(addr: string): HerdsmanDevice | undefined;
      };
      const device = ctrl.getDeviceByIeeeAddr(ieeeAddr);
      if (!device) {
        throw new Error(`Gerät ${ieeeAddr} nicht gefunden.`);
      }
    }
    const updated = await this.deviceStore.set(ieeeAddr, {
      friendlyName: input.friendlyName,
      room: input.room,
    });
    const deviceInfo = this.listDevices().find((d) => d.ieeeAddr === ieeeAddr);
    if (deviceInfo) {
      void this.matterBridge?.syncDevice(deviceInfo);
    }
    return updated;
  }

  private async recordEvent(input: Omit<TelemetryEvent, "id" | "ts">): Promise<void> {
    const event: TelemetryEvent = {
      id: crypto.randomUUID(),
      ts: new Date().toISOString(),
      ...input,
    };

    this.events.unshift(event);
    if (this.events.length > MAX_EVENT_HISTORY) {
      this.events.length = MAX_EVENT_HISTORY;
    }

    for (const listener of this.sseListeners) {
      listener(event);
    }

    if (event.type === "telemetry") {
      await this.sink.write(event);
      const mergedMetrics = this.deviceStates.get(event.ieeeAddr) ?? event.metrics;
      void this.ruleEngine.evaluate({ ...event, metrics: mergedMetrics });
    }
  }

  subscribe(listener: (event: TelemetryEvent) => void): () => void {
    this.sseListeners.add(listener);
    return () => {
      this.sseListeners.delete(listener);
    };
  }

  getStatus(): HubStatus {
    return {
      zigbee: {
        connected: this.connected,
        connecting: this.connecting,
        host: this.config.host,
        port: this.config.port,
        adapter: this.config.adapter,
        permitJoinRemaining: this.permitJoinRemaining,
        lastError: this.lastError,
      },
      influx: this.sink.getStats(),
      matter: this.matterBridge?.getStatus() ?? {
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
      deviceCount: this.listDevices().length,
    };
  }

  listDevices(): ZigbeeDeviceInfo[] {
    if (!this.controller) {
      return [];
    }

    const rawDevices = (this.controller as unknown as { getDevices(): HerdsmanDevice[] }).getDevices();
    return rawDevices
      .filter((d) => d.type !== "Coordinator")
      .map((d) => {
        const state = this.deviceStates.get(d.ieeeAddr) ?? {};
        const stateVendor = typeof state.manufacturerName === "string" ? state.manufacturerName : undefined;
        const stateModel = typeof state.modelId === "string" ? state.modelId : undefined;
        const vendor = d.manufacturerName ?? stateVendor ?? "unknown";
        const modelId = d.modelID ?? stateModel ?? "unknown";
        const powerSource = d.powerSource && d.powerSource !== "unknown" ? d.powerSource : state.powerSource === 3 ? "Battery" : "unknown";
        return {
          ieeeAddr: d.ieeeAddr,
          friendlyName: this.getFriendlyName(d),
          room: this.getRoom(d.ieeeAddr) ?? "",
          type: d.type,
          vendor,
          modelId,
          manufacturerName: vendor,
          powerSource,
          interviewCompleted: d.interviewCompleted,
          lastSeen: typeof d.lastSeen === "number" ? new Date(d.lastSeen).toISOString() : null,
          state,
        };
      });
  }

  listEvents(limit = 50): TelemetryEvent[] {
    return this.events.slice(0, Math.max(1, Math.min(limit, MAX_EVENT_HISTORY)));
  }

  async getDeviceHistory(ieeeAddr: string, range: HistoryRange): Promise<HistoryPoint[]> {
    return await this.sink.queryHistory(ieeeAddr, range);
  }

  async getClimateHistory(range: HistoryRange, field: ClimateField = "temperature"): Promise<ClimateSeries[]> {
    let byIeee: Map<string, Array<{ ts: string; value: number }>>;
    if (field === "dew_point") {
      const [temps, hums] = await Promise.all([
        this.sink.queryClimateHistory(range, "temperature"),
        this.sink.queryClimateHistory(range, "humidity"),
      ]);
      byIeee = new Map();
      for (const [ieee, tempPoints] of temps.entries()) {
        const humPoints = hums.get(ieee);
        if (!humPoints || humPoints.length === 0) {
          continue;
        }
        const tempByTs = new Map(tempPoints.map((p) => [p.ts, p.value]));
        const humByTs = new Map(humPoints.map((p) => [p.ts, p.value]));
        const allTs = [...new Set([...tempByTs.keys(), ...humByTs.keys()])].sort((a, b) => a.localeCompare(b));

        let lastTemp: number | null = null;
        let lastHum: number | null = null;
        const dewPoints: Array<{ ts: string; value: number }> = [];

        for (const ts of allTs) {
          const t = tempByTs.get(ts);
          if (t !== undefined) lastTemp = t;
          const h = humByTs.get(ts);
          if (h !== undefined) lastHum = h;
          if (lastTemp === null || lastHum === null) {
            continue;
          }
          const td = calcDewPoint(lastTemp, lastHum);
          if (td !== null) {
            dewPoints.push({ ts, value: td });
          }
        }
        if (dewPoints.length > 0) {
          byIeee.set(ieee, dewPoints);
        }
      }
    } else {
      byIeee = await this.sink.queryClimateHistory(range, field);
    }

    const deviceMap = new Map(this.listDevices().map((d) => [d.ieeeAddr, d]));
    const series: ClimateSeries[] = [];

    for (const [ieeeAddr, points] of byIeee.entries()) {
      if (points.length === 0) {
        continue;
      }
      const dev = deviceMap.get(ieeeAddr);
      const stored = this.deviceStore.get(ieeeAddr);
      const friendlyName = dev?.friendlyName ?? stored?.friendlyName ?? ieeeAddr;
      const room = (dev?.room ?? stored?.room ?? "").trim();
      const label = room ? `${room} (${friendlyName})` : friendlyName;
      series.push({ ieeeAddr, friendlyName, room, label, points });
    }

    series.sort((a, b) => a.label.localeCompare(b.label, "de"));
    return series;
  }

  listRules(): RuleDefinition[] {
    return this.ruleEngine.list();
  }

  async saveRule(rule: RuleDefinition): Promise<RuleDefinition> {
    return await this.ruleEngine.upsert(rule);
  }

  async deleteRule(id: string): Promise<boolean> {
    return await this.ruleEngine.remove(id);
  }

  async permitJoin(seconds: number): Promise<{ permitJoinRemaining: number }> {
    if (!this.controller || !this.connected) {
      throw new Error("Zigbee-Controller ist nicht verbunden.");
    }

    const ctrl = this.controller as unknown as {
      permitJoin(time: number, device?: unknown): Promise<void>;
    };

    const enable = seconds > 0;
    await ctrl.permitJoin(seconds);

    if (this.permitJoinTimer !== null) {
      clearInterval(this.permitJoinTimer);
      this.permitJoinTimer = null;
    }

    this.permitJoinRemaining = seconds;
    if (enable) {
      this.permitJoinTimer = setInterval(() => {
        this.permitJoinRemaining = Math.max(0, this.permitJoinRemaining - 1);
        if (this.permitJoinRemaining === 0 && this.permitJoinTimer !== null) {
          clearInterval(this.permitJoinTimer);
          this.permitJoinTimer = null;
        }
      }, 1000);
    }

    return { permitJoinRemaining: this.permitJoinRemaining };
  }

  async sendCommand(ieeeAddr: string, command: DeviceCommand): Promise<{ ok: boolean; state: Record<string, MetricValue> }> {
    if (!this.controller || !this.connected) {
      throw new Error("Zigbee-Controller ist nicht verbunden.");
    }

    const ctrl = this.controller as unknown as {
      getDeviceByIeeeAddr(addr: string): HerdsmanDevice | undefined;
    };
    const device = ctrl.getDeviceByIeeeAddr(ieeeAddr);
    if (!device) {
      throw new Error(`Gerät ${ieeeAddr} nicht gefunden.`);
    }

    const endpoint = device.endpoints[0] ?? device.getEndpoint(1);
    if (!endpoint) {
      throw new Error(`Gerät ${ieeeAddr} besitzt keinen aktiven Endpoint.`);
    }

    const converter = await this.resolveConverter(device);
    const currentState = this.deviceStates.get(ieeeAddr) ?? {};
    const nextState: Record<string, MetricValue> = { ...currentState };

    const entries = Object.entries(command).filter(([, v]) => v !== undefined) as Array<[string, MetricValue]>;
    for (const [key, value] of entries) {
      const tz = converter?.toZigbee?.find((c) => c.key.includes(key) && typeof c.convertSet === "function");
      if (tz?.convertSet) {
        const res = await tz.convertSet(endpoint, key, value, {
          state: nextState,
          message: command as Record<string, unknown>,
          device,
        });
        if (res?.state) {
          Object.assign(nextState, extractMetrics(res.state));
        } else {
          nextState[key] = value;
        }
        continue;
      }

      if (key === "state" && typeof value === "string") {
        const cmdName = value.toLowerCase();
        await endpoint.command("genOnOff", cmdName, {});
        nextState.state = value === "TOGGLE" ? (currentState.state === "ON" ? "OFF" : "ON") : value;
      }
    }

    this.deviceStates.set(ieeeAddr, nextState);

    await this.recordEvent({
      ieeeAddr,
      friendlyName: this.getFriendlyName(device),
      modelId: converter?.model ?? device.modelID ?? "unknown",
      vendor: converter?.vendor ?? device.manufacturerName ?? "unknown",
      type: "command",
      metrics: nextState,
    });

    return { ok: true, state: nextState };
  }
}

let singleton: HomemateZigbeeService | null = null;

/** Liefert die zentrale Instanz des Homemate-Zigbee-Services. */
export function getZigbeeService(): HomemateZigbeeService {
  if (!singleton) {
    const zigbeeConfig = getZigbeeConfig();
    const influxSink = new InfluxDbSink(getInfluxConfig());
    const deviceStore = new DeviceConfigStore(zigbeeConfig.dataDir);
    const stateStore = new DeviceStateStore(zigbeeConfig.dataDir);
    let serviceRef: HomemateZigbeeService | null = null;
    const ruleEngine = new RuleEngine(zigbeeConfig.dataDir, getEventmateConfig(), async (ieeeAddr, command) => {
      if (serviceRef) {
        await serviceRef.sendCommand(ieeeAddr, command);
      }
    });
    const service = new HomemateZigbeeService(zigbeeConfig, influxSink, deviceStore, stateStore, ruleEngine);
    serviceRef = service;
    const matterBridge = new HomemateMatterBridge(getMatterConfig(), async (ieeeAddr, command) => {
      await service.sendCommand(ieeeAddr, command);
    });
    service.attachMatterBridge(matterBridge);
    singleton = service;
  }
  return singleton;
}

export type { EventSink };
