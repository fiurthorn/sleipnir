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
type ActiveTab = "devices" | "climate" | "rules" | "events";
type ClimateField = "temperature" | "humidity" | "dew_point";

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
  powerSource?: string;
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
  pressure?: number;
  occupancy?: boolean;
  illumination?: string;
  state?: string;
}

interface ClimateSeriesPoint {
  ts: string;
  value: number;
}

interface ClimateSeries {
  ieeeAddr: string;
  friendlyName: string;
  room: string;
  label: string;
  points: ClimateSeriesPoint[];
}

interface ClimateChartLine {
  ieeeAddr: string;
  roomLabel: string;
  subLabel: string;
  color: string;
  dotStyle: string;
  linePath: string;
  lastX: number;
  lastY: number;
  currentValueLabel: string;
  dewPointLabel: string;
  dewPointBadgeClass: string;
  hasDewPointInfo: boolean;
  visible: boolean;
  itemClass: string;
}

interface DewPointAssessment {
  dewPoint: number;
  spread: number;
  status: "OK" | "Lüften" | "Kritisch";
  badgeClass: string;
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
  return (b * gamma) / denom;
}

function assessDeviceDewPoint(device: ZigbeeDeviceInfo): DewPointAssessment | null {
  const temp = device.state?.temperature;
  const hum = device.state?.humidity;
  if (typeof temp !== "number" || typeof hum !== "number") {
    return null;
  }
  const rawTd = typeof device.state?.dew_point === "number" ? device.state.dew_point : calcDewPoint(temp, hum);
  if (rawTd === null) {
    return null;
  }
  const dewPoint = Math.round(rawTd * 10) / 10;
  const spread = Math.round((temp - dewPoint) * 10) / 10;
  if (spread < 2.0) {
    return { dewPoint, spread, status: "Kritisch", badgeClass: "badge-error" };
  }
  if (spread < 4.0) {
    return { dewPoint, spread, status: "Lüften", badgeClass: "badge-warning" };
  }
  return { dewPoint, spread, status: "OK", badgeClass: "badge-success" };
}

const CLIMATE_COLORS = [
  "#f59e0b",
  "#0ea5e9",
  "#10b981",
  "#ec4899",
  "#8b5cf6",
  "#f97316",
  "#14b8a6",
  "#ef4444",
  "#6366f1",
  "#84cc16",
];

interface ChartTimelineEntry {
  key: string;
  timeLabel: string;
  label: string;
  badgeClass: string;
}

interface RuleCondition {
  field: string;
  gt?: number;
  lt?: number;
  gte?: number;
  lte?: number;
  eq?: string | number | boolean;
}

interface DraftCondition {
  key: string;
  field: "temperature" | "humidity" | "pressure" | "occupancy" | "illumination" | "state" | "battery";
  op: "gt" | "lt" | "gte" | "lte" | "eq";
  value: string;
}

interface DraftAction {
  key: string;
  type: "eventmate" | "zigbee_command";
  severity: "error" | "critical" | "warning" | "info" | "info_push";
  title: string;
  ieee: string;
  state: "ON" | "OFF" | "TOGGLE";
}

interface RuleDefinition {
  id: string;
  name: string;
  enabled: boolean;
  match: {
    ieee?: string;
    room?: string;
  };
  when: {
    all?: RuleCondition[];
    any?: RuleCondition[];
  };
  cooldownMinutes: number;
  then: Array<{
    type: "eventmate" | "zigbee_command";
    severity?: "error" | "critical" | "warning" | "info";
    push?: boolean;
    title?: string;
    details?: string;
    ieee?: string;
    state?: "ON" | "OFF" | "TOGGLE";
  }>;
}

interface AlpineThemeStore {
  mode: "dark" | "light";
}

interface SvgChartPoint {
  x: number;
  y: number;
  ts: string;
  val: number;
}

interface SvgChartGeometry {
  line: string;
  area: string;
  lastX: number;
  lastY: number;
  points: SvgChartPoint[];
}

function buildSvgChart(values: number[], timestamps: string[] = []): SvgChartGeometry {
  if (values.length === 0) {
    return { line: "", area: "", lastX: 0, lastY: 0, points: [] };
  }
  const width = 320;
  const height = 110;
  const padY = 12;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const coords: SvgChartPoint[] = values.map((val, idx) => {
    const x = values.length === 1 ? width / 2 : (idx / (values.length - 1)) * width;
    const y = height - padY - ((val - min) / span) * (height - padY * 2);
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      ts: timestamps[idx] ?? "",
      val,
    };
  });

  if (coords.length === 1) {
    const { y } = coords[0];
    return {
      line: `M 0 ${y} L ${width} ${y}`,
      area: `M 0 ${y} L ${width} ${y} L ${width} ${height} L 0 ${height} Z`,
      lastX: width / 2,
      lastY: y,
      points: coords,
    };
  }

  const line = coords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const last = coords[coords.length - 1];
  const first = coords[0];
  const area = `${line} L ${last.x} ${height} L ${first.x} ${height} Z`;
  return { line, area, lastX: last.x, lastY: last.y, points: coords };
}

function resolveSvgCursorY(event: MouseEvent, height = 200): number | null {
  const target = event.currentTarget;
  if (!(target instanceof Element)) {
    return null;
  }
  const rect = target.getBoundingClientRect();
  if (rect.height <= 0) {
    return null;
  }
  const ratio = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
  return ratio * height;
}

function resolveSvgCursorX(event: MouseEvent, width = 320): number | null {
  const target = event.currentTarget;
  if (!(target instanceof Element)) {
    return null;
  }
  const rect = target.getBoundingClientRect();
  if (rect.width <= 0) {
    return null;
  }
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  return ratio * width;
}

function findNearestChartPoint(points: SvgChartPoint[], cursorX: number): SvgChartPoint | null {
  if (points.length === 0) {
    return null;
  }
  let best = points[0];
  let bestDist = Math.abs(points[0].x - cursorX);
  for (let i = 1; i < points.length; i++) {
    const dist = Math.abs(points[i].x - cursorX);
    if (dist < bestDist) {
      best = points[i];
      bestDist = dist;
    }
  }
  return best;
}

function buildMotionPeaksPath(points: HistoryPoint[], range: HistoryRange): string {
  const width = 320;
  const baseY = 98;
  const peakTopY = 18;
  const rangeMsMap: Record<HistoryRange, number> = {
    "1h": 3600_000,
    "6h": 6 * 3600_000,
    "24h": 24 * 3600_000,
    "7d": 7 * 24 * 3600_000,
  };
  const endMs = Date.now();
  const rangeMs = rangeMsMap[range] ?? 24 * 3600_000;
  const startMs = endMs - rangeMs;

  const segments: string[] = [`M 0 ${baseY} L ${width} ${baseY}`];
  for (const p of points) {
    if (p.occupancy !== true) {
      continue;
    }
    const ms = Date.parse(p.ts);
    if (!Number.isFinite(ms)) {
      continue;
    }
    const ratio = Math.min(1, Math.max(0, (ms - startMs) / rangeMs));
    const x = Math.round(ratio * width * 10) / 10;
    segments.push(`M ${x} ${baseY} L ${x} ${peakTopY}`);
  }
  return segments.join(" ");
}

function formatShortTime(ts: string): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) {
    return ts;
  }
  return date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

function formatFieldLabel(field: string): string {
  if (field === "temperature") {
    return "Temperatur";
  }
  if (field === "humidity") {
    return "Luftfeuchte";
  }
  if (field === "pressure") {
    return "Luftdruck";
  }
  if (field === "occupancy") {
    return "Bewegung";
  }
  if (field === "illumination") {
    return "Umgebungslicht";
  }
  return field;
}

function formatFieldUnit(field: string): string {
  if (field === "temperature") {
    return " °C";
  }
  if (field === "humidity") {
    return " %";
  }
  if (field === "pressure") {
    return " hPa";
  }
  return "";
}

interface HomemateState {
  status: HubStatus;
  devices: ZigbeeDeviceInfo[];
  events: TelemetryEvent[];
  rules: RuleDefinition[];
  activeTab: ActiveTab;
  ruleFilterIeee: string | null;
  editingRuleId: string | null;
  editingRuleEnabled: boolean;
  newRuleName: string;
  newRuleIeee: string;
  newRuleLogic: "any" | "all";
  newRuleConditions: DraftCondition[];
  newRuleActions: DraftAction[];
  newRuleCooldown: string;
  historyPoints: HistoryPoint[];
  historyRange: HistoryRange;
  climateSeries: ClimateSeries[];
  climateRange: HistoryRange;
  climateField: ClimateField;
  climateHiddenIeees: string[];
  climateHoverX: number | null;
  climateHoverTs: number | null;
  hoveredClimateIeee: string | null;
  hoveredClimateChartIeee: string | null;
  climateLoading: boolean;
  selectedChartIeee: string | null;
  tempHoverPoint: SvgChartPoint | null;
  humHoverPoint: SvgChartPoint | null;
  pressureHoverPoint: SvgChartPoint | null;
  occupancyHoverX: number | null;
  occupancyHoverLabel: string;
  sseConnected: boolean;
  busy: boolean;
  deviceFilter: string;
  editingIeee: string | null;
  copiedIeee: string | null;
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
  readonly zigbeeDotClass: string;
  readonly zigbeeStatusLabel: string;
  readonly zigbeeAddress: string;
  readonly influxDotClass: string;
  readonly influxStatusLabel: string;
  readonly influxWrittenLabel: string;
  readonly matterDotClass: string;
  readonly matterStatusLabel: string;
  readonly matterPortLabel: string;
  readonly hasMatterQr: boolean;
  readonly matterModalClass: string;
  readonly matterIdsLabel: string;
  readonly devicesCountLabel: string;
  readonly hasSystemError: boolean;
  readonly systemErrorText: string;
  readonly isTabDevices: boolean;
  readonly isTabClimate: boolean;
  readonly isTabRules: boolean;
  readonly isTabEvents: boolean;
  readonly isEditingRule: boolean;
  readonly ruleFormHeading: string;
  readonly ruleSubmitLabel: string;
  readonly tabDevicesClass: string;
  readonly tabClimateClass: string;
  readonly tabRulesClass: string;
  readonly tabEventsClass: string;
  readonly hasClimateSeries: boolean;
  readonly hasNoClimateSeries: boolean;
  readonly hasVisibleClimateLines: boolean;
  readonly climateLines: ClimateChartLine[];
  readonly climateVisibleLines: ClimateChartLine[];
  readonly climateAxisMaxLabel: string;
  readonly climateAxisMidLabel: string;
  readonly climateAxisMinLabel: string;
  readonly climateXStartLabel: string;
  readonly climateXMidLabel: string;
  readonly climateXEndLabel: string;
  readonly hasClimateHover: boolean;
  readonly climateHoverLineX: number;
  readonly climateHoverTimeLabel: string;
  readonly climateRangeBtnClass1h: string;
  readonly climateRangeBtnClass6h: string;
  readonly climateRangeBtnClass24h: string;
  readonly climateRangeBtnClass7d: string;
  readonly climateFieldBtnClassTemp: string;
  readonly climateFieldBtnClassHum: string;
  readonly climateFieldBtnClassDew: string;
  readonly climateHeadingLabel: string;
  readonly hasClimateIndex: boolean;
  readonly climateAvgTempLabel: string;
  readonly climateAvgHumLabel: string;
  readonly climateAvgDewPointLabel: string;
  readonly climateIndexStatusLabel: string;
  readonly climateIndexBadgeClass: string;
  readonly climateMinSpreadLabel: string;
  readonly climateVentTipLabel: string;
  readonly rulesTabLabel: string;
  readonly eventsTabLabel: string;
  readonly hasRuleFilter: boolean;
  readonly ruleFilterLabel: string;
  readonly filteredRules: RuleDefinition[];
  readonly hasFilteredRules: boolean;
  readonly hasNoFilteredRules: boolean;
  readonly logicBtnAnyClass: string;
  readonly logicBtnAllClass: string;
  readonly canRemoveCondition: boolean;
  readonly canRemoveAction: boolean;
  readonly hasNoDevices: boolean;
  readonly hasDevices: boolean;
  readonly filteredDevices: ZigbeeDeviceInfo[];
  readonly hasDeviceFilter: boolean;
  readonly hasNoFilteredDevices: boolean;
  readonly deviceFilterCountLabel: string;
  readonly hasNoEvents: boolean;
  readonly hasEvents: boolean;
  readonly hasOpenChart: boolean;
  readonly chartModalClass: string;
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
  readonly pressureValues: number[];
  readonly occupancyValues: number[];
  readonly chartShowsTemp: boolean;
  readonly chartShowsHumidity: boolean;
  readonly chartShowsPressure: boolean;
  readonly chartShowsOccupancy: boolean;
  readonly chartShowsIllumination: boolean;
  readonly hasTempPoints: boolean;
  readonly hasNoTempPoints: boolean;
  readonly hasHumPoints: boolean;
  readonly hasNoHumPoints: boolean;
  readonly hasPressurePoints: boolean;
  readonly hasNoPressurePoints: boolean;
  readonly hasOccupancyPoints: boolean;
  readonly hasNoOccupancyPoints: boolean;
  readonly occupancyCurrentLabel: string;
  readonly occupancyMotionCountLabel: string;
  readonly occupancyLinePath: string;
  readonly occupancyAreaPath: string;
  readonly occupancyLastX: number;
  readonly occupancyLastY: number;
  readonly occupancyTimeline: ChartTimelineEntry[];
  readonly illuminationCurrentLabel: string;
  readonly hasIlluminationPoints: boolean;
  readonly hasNoIlluminationPoints: boolean;
  readonly illuminationTimeline: ChartTimelineEntry[];
  readonly tempCurrentLabel: string;
  readonly tempMinLabel: string;
  readonly tempMaxLabel: string;
  readonly tempLinePath: string;
  readonly tempAreaPath: string;
  readonly tempLastX: number;
  readonly tempLastY: number;
  readonly tempAxisMaxLabel: string;
  readonly tempAxisMidLabel: string;
  readonly tempAxisMinLabel: string;
  readonly humAxisMaxLabel: string;
  readonly humAxisMidLabel: string;
  readonly humAxisMinLabel: string;
  readonly pressureAxisMaxLabel: string;
  readonly pressureAxisMidLabel: string;
  readonly pressureAxisMinLabel: string;
  readonly chartXStartLabel: string;
  readonly chartXMidLabel: string;
  readonly chartXEndLabel: string;
  readonly motionXStartLabel: string;
  readonly motionXMidLabel: string;
  readonly motionXEndLabel: string;
  readonly hasTempHover: boolean;
  readonly tempHoverX: number;
  readonly tempHoverY: number;
  readonly humCurrentLabel: string;
  readonly humMinLabel: string;
  readonly humMaxLabel: string;
  readonly humLinePath: string;
  readonly humAreaPath: string;
  readonly humLastX: number;
  readonly humLastY: number;
  readonly hasHumHover: boolean;
  readonly humHoverX: number;
  readonly humHoverY: number;
  readonly pressureCurrentLabel: string;
  readonly pressureMinLabel: string;
  readonly pressureMaxLabel: string;
  readonly pressureLinePath: string;
  readonly pressureAreaPath: string;
  readonly pressureLastX: number;
  readonly pressureLastY: number;
  readonly hasPressureHover: boolean;
  readonly pressureHoverX: number;
  readonly pressureHoverY: number;
  readonly hasOccupancyHover: boolean;
  readonly occupancyHoverLineX: number;
  readonly occupancyHoverText: string;
  onTempChartMove(event: MouseEvent): void;
  clearTempChartHover(): void;
  onHumChartMove(event: MouseEvent): void;
  clearHumChartHover(): void;
  onPressureChartMove(event: MouseEvent): void;
  clearPressureChartHover(): void;
  onOccupancyChartMove(event: MouseEvent): void;
  clearOccupancyChartHover(): void;
  readonly chartTimeSpanLabel: string;
  readonly chartPointsCountLabel: string;
  init(): Promise<void>;
  connectSse(): void;
  refresh(): Promise<void>;
  loadHistory(): Promise<void>;
  loadClimateHistory(): Promise<void>;
  setTabDevices(): void;
  setTabClimate(): void;
  setTabRules(): void;
  setTabEvents(): void;
  setClimateRange1h(): Promise<void>;
  setClimateRange6h(): Promise<void>;
  setClimateRange24h(): Promise<void>;
  setClimateRange7d(): Promise<void>;
  setClimateFieldTemp(): Promise<void>;
  setClimateFieldHum(): Promise<void>;
  setClimateFieldDew(): Promise<void>;
  toggleClimateSeries(line: ClimateChartLine): void;
  hoverClimateSeries(line: ClimateChartLine): void;
  clearClimateSeriesHover(): void;
  hasClimateSlot(idx: number): boolean;
  climateSlotPath(idx: number): string;
  climateSlotColor(idx: number): string;
  climateSlotLastX(idx: number): number;
  climateSlotLastY(idx: number): number;
  climateSlotStrokeWidth(idx: number): number;
  climateSlotOpacity(idx: number): number;
  climateSlotRadius(idx: number): number;
  onClimateChartMove(event: MouseEvent): void;
  clearClimateChartHover(): void;
  openDeviceRules(device: ZigbeeDeviceInfo): void;
  clearRuleFilter(): void;
  clearDeviceFilter(): void;
  setLogicAny(): void;
  setLogicAll(): void;
  addRuleCondition(): void;
  removeRuleCondition(cond: DraftCondition): void;
  addEventmateAction(): void;
  addZigbeeAction(): void;
  removeRuleAction(act: DraftAction): void;
  isEventmateAction(act: DraftAction): boolean;
  isZigbeeAction(act: DraftAction): boolean;
  actionTypeLabel(act: DraftAction): string;
  createRule(): Promise<void>;
  startEditRule(rule: RuleDefinition): void;
  cancelEditRule(): void;
  toggleRuleEnabled(rule: RuleDefinition): Promise<void>;
  deleteRule(rule: RuleDefinition): Promise<void>;
  ruleBadgeClass(rule: RuleDefinition): string;
  ruleStatusText(rule: RuleDefinition): string;
  ruleToggleLabel(rule: RuleDefinition): string;
  ruleTargetLabel(rule: RuleDefinition): string;
  ruleConditionLabel(rule: RuleDefinition): string;
  ruleActionLabel(rule: RuleDefinition): string;
  ruleCooldownLabel(rule: RuleDefinition): string;
  setHistoryRange(range: HistoryRange): Promise<void>;
  setHistoryRange1h(): Promise<void>;
  setHistoryRange6h(): Promise<void>;
  setHistoryRange24h(): Promise<void>;
  setHistoryRange7d(): Promise<void>;
  togglePermitJoin(): Promise<void>;
  toggleMatterQr(): void;
  closeMatterQr(): void;
  toggleChart(device: ZigbeeDeviceInfo): Promise<void>;
  closeChart(): void;
  chartBtnClass(device: ZigbeeDeviceInfo): string;
  isEditing(device: ZigbeeDeviceInfo): boolean;
  startEditDevice(device: ZigbeeDeviceInfo): void;
  copyDeviceId(device: ZigbeeDeviceInfo): Promise<void>;
  copyIdBtnLabel(device: ZigbeeDeviceInfo): string;
  copyIdBtnClass(device: ZigbeeDeviceInfo): string;
  cancelEdit(): void;
  saveDeviceMetadata(device: ZigbeeDeviceInfo): Promise<void>;
  turnOn(device: ZigbeeDeviceInfo): Promise<void>;
  requestTurnOff(device: ZigbeeDeviceInfo): void;
  cancelTurnOff(): void;
  confirmTurnOff(): Promise<void>;
  turnOff(device: ZigbeeDeviceInfo): Promise<void>;
  sendCommand(ieeeAddr: string, payload: Record<string, unknown>): Promise<void>;
  isPureSensor(device: ZigbeeDeviceInfo): boolean;
  showSwitchControls(device: ZigbeeDeviceInfo): boolean;
  deviceTypeBadge(device: ZigbeeDeviceInfo): string;
  deviceSubtitle(device: ZigbeeDeviceInfo): string;
  deviceOptionLabel(device: ZigbeeDeviceInfo): string;
  hasTemp(device: ZigbeeDeviceInfo): boolean;
  formatTemp(device: ZigbeeDeviceInfo): string;
  hasHumidity(device: ZigbeeDeviceInfo): boolean;
  formatHumidity(device: ZigbeeDeviceInfo): string;
  hasDewPoint(device: ZigbeeDeviceInfo): boolean;
  formatDewPoint(device: ZigbeeDeviceInfo): string;
  dewPointStatusLabel(device: ZigbeeDeviceInfo): string;
  dewPointBadgeClass(device: ZigbeeDeviceInfo): string;
  hasPressure(device: ZigbeeDeviceInfo): boolean;
  formatPressure(device: ZigbeeDeviceInfo): string;
  hasSwitchState(device: ZigbeeDeviceInfo): boolean;
  formatSwitchState(device: ZigbeeDeviceInfo): string;
  switchBadgeClass(device: ZigbeeDeviceInfo): string;
  onBtnClass(device: ZigbeeDeviceInfo): string;
  offBtnClass(device: ZigbeeDeviceInfo): string;
  hasBrightness(device: ZigbeeDeviceInfo): boolean;
  hasOccupancy(device: ZigbeeDeviceInfo): boolean;
  formatOccupancy(device: ZigbeeDeviceInfo): string;
  occupancyBadgeClass(device: ZigbeeDeviceInfo): string;
  hasIllumination(device: ZigbeeDeviceInfo): boolean;
  formatIllumination(device: ZigbeeDeviceInfo): string;
  formatBrightness(device: ZigbeeDeviceInfo): string;
  hasNoMetrics(device: ZigbeeDeviceInfo): boolean;
  hasBattery(device: ZigbeeDeviceInfo): boolean;
  formatBattery(device: ZigbeeDeviceInfo): string;
  batteryTextClass(device: ZigbeeDeviceInfo): string;
  hasLqi(device: ZigbeeDeviceInfo): boolean;
  formatLqi(device: ZigbeeDeviceInfo): string;
  formatJson(data: Record<string, unknown>): string;
  formatTime(iso: string): string;
}

document.addEventListener("alpine:init", () => {
  const Alpine = (globalThis as unknown as {
    Alpine: AlpineInstance & {
      store(name: string): AlpineThemeStore;
      $persist<T>(initial: T): { as(key: string): T };
    };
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
    rules: [],
    activeTab: Alpine.$persist<"devices" | "rules" | "climate" | "events">("devices").as("homemate_active_tab_v1"),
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
    climateField: Alpine.$persist<"temperature" | "humidity">("temperature").as("homemate_climate_field_v1"),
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
      if (this.status.zigbee.connected) {
        return "bg-success";
      }
      return this.status.zigbee.connecting ? "bg-warning animate-pulse" : "bg-error";
    },
    get zigbeeStatusLabel(): string {
      if (this.status.zigbee.connected) {
        return "Verbunden";
      }
      return this.status.zigbee.connecting ? "Verbinde …" : "Getrennt";
    },
    get zigbeeAddress(): string {
      if (!this.status.zigbee.host) {
        return "";
      }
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
      if (!this.status.matter.enabled) {
        return "bg-base-content/30";
      }
      if (!this.status.matter.running) {
        return "bg-error";
      }
      return this.status.matter.commissioned ? "bg-success" : "bg-warning";
    },
    get matterStatusLabel(): string {
      if (!this.status.matter.enabled) {
        return "Aus";
      }
      if (!this.status.matter.running) {
        return "Gestoppt";
      }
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
      if (this.status.zigbee.lastError) {
        errs.push(`Zigbee: ${this.status.zigbee.lastError}`);
      }
      if (this.status.influx.lastError) {
        errs.push(`InfluxDB: ${this.status.influx.lastError}`);
      }
      if (this.status.matter.lastError) {
        errs.push(`Matter: ${this.status.matter.lastError}`);
      }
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
    get isEditingRule(): boolean {
      return this.editingRuleId !== null;
    },
    get ruleFormHeading(): string {
      return this.editingRuleId ? "Regel bearbeiten" : "Neue Regel erstellen";
    },
    get ruleSubmitLabel(): string {
      return this.editingRuleId ? "Änderungen speichern" : "Regel speichern";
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
    get climateHeadingLabel(): string {
      if (this.climateField === "humidity") return "Hausklima – Luftfeuchte (%)";
      if (this.climateField === "dew_point") return "Hausklima – Taupunkt (°C)";
      return "Hausklima – Temperatur (°C)";
    },
    get climateRangeBtnClass1h(): string {
      return this.climateRange === "1h" ? "btn-primary" : "btn-ghost";
    },
    get climateRangeBtnClass6h(): string {
      return this.climateRange === "6h" ? "btn-primary" : "btn-ghost";
    },
    get climateRangeBtnClass24h(): string {
      return this.climateRange === "24h" ? "btn-primary" : "btn-ghost";
    },
    get climateRangeBtnClass7d(): string {
      return this.climateRange === "7d" ? "btn-primary" : "btn-ghost";
    },
    get climateFieldBtnClassTemp(): string {
      return this.climateField === "temperature" ? "btn-primary" : "btn-ghost";
    },
    get climateFieldBtnClassHum(): string {
      return this.climateField === "humidity" ? "btn-primary" : "btn-ghost";
    },
    get climateFieldBtnClassDew(): string {
      return this.climateField === "dew_point" ? "btn-primary" : "btn-ghost";
    },
    get hasClimateIndex(): boolean {
      return this.devices.some((d) => assessDeviceDewPoint(d) !== null);
    },
    get climateAvgTempLabel(): string {
      const vals = this.devices.map((d) => d.state?.temperature).filter((v): v is number => typeof v === "number");
      if (vals.length === 0) return "– °C";
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      return `${avg.toFixed(1).replace(".", ",")} °C`;
    },
    get climateAvgHumLabel(): string {
      const vals = this.devices.map((d) => d.state?.humidity).filter((v): v is number => typeof v === "number");
      if (vals.length === 0) return "– %";
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      return `${avg.toFixed(1).replace(".", ",")} %`;
    },
    get climateAvgDewPointLabel(): string {
      const assessments = this.devices
        .map((d) => assessDeviceDewPoint(d))
        .filter((a): a is DewPointAssessment => a !== null);
      if (assessments.length === 0) return "– °C";
      const avg = assessments.reduce((a, b) => a + b.dewPoint, 0) / assessments.length;
      return `${avg.toFixed(1).replace(".", ",")} °C`;
    },
    get climateIndexStatusLabel(): string {
      const rows = this.devices
        .map((d) => ({ dev: d, res: assessDeviceDewPoint(d) }))
        .filter((r): r is { dev: ZigbeeDeviceInfo; res: DewPointAssessment } => r.res !== null);
      if (rows.length === 0) return "Keine Daten";
      rows.sort((a, b) => a.res.spread - b.res.spread);
      const worst = rows[0];
      const worstRoom = worst.dev.room || worst.dev.friendlyName;
      if (worst.res.spread < 2.0) {
        return `Schimmelgefahr: ${worstRoom}`;
      }
      if (worst.res.spread < 4.0) {
        return `Lüften: ${worstRoom}`;
      }
      return "Alle Räume OK";
    },
    get climateIndexBadgeClass(): string {
      const spreads = this.devices
        .map((d) => assessDeviceDewPoint(d)?.spread)
        .filter((v): v is number => typeof v === "number");
      if (spreads.length === 0) return "badge-ghost";
      const minSpread = Math.min(...spreads);
      if (minSpread < 2.0) return "badge-error";
      if (minSpread < 4.0) return "badge-warning";
      return "badge-success";
    },
    get climateMinSpreadLabel(): string {
      const spreads = this.devices
        .map((d) => assessDeviceDewPoint(d)?.spread)
        .filter((v): v is number => typeof v === "number");
      if (spreads.length === 0) return "Min Δ –";
      return `Min Abstand ${Math.min(...spreads).toFixed(1).replace(".", ",")} °C`;
    },
    get climateVentTipLabel(): string {
      const rows = this.devices
        .map((d) => ({ name: d.room || d.friendlyName, res: assessDeviceDewPoint(d) }))
        .filter((r): r is { name: string; res: DewPointAssessment } => r.res !== null);
      if (rows.length < 2) return "";
      rows.sort((a, b) => a.res.dewPoint - b.res.dewPoint);
      const driest = rows[0];
      const wettest = rows[rows.length - 1];
      return `Trockenster Taupunkt: ${driest.name} (${driest.res.dewPoint.toFixed(1).replace(".", ",")} °C) · Feuchtester: ${wettest.name} (${
        wettest.res.dewPoint.toFixed(1).replace(".", ",")
      } °C)`;
    },
    get hasClimateSeries(): boolean {
      return this.climateSeries.length > 0;
    },
    get hasNoClimateSeries(): boolean {
      return this.climateSeries.length === 0;
    },
    get climateLines(): ClimateChartLine[] {
      const width = 640;
      const height = 200;
      const padY = 12;
      const hidden = new Set(this.climateHiddenIeees);

      let minTs = Infinity;
      let maxTs = -Infinity;
      let minVal = Infinity;
      let maxVal = -Infinity;

      for (const s of this.climateSeries) {
        if (hidden.has(s.ieeeAddr)) continue;
        for (const p of s.points) {
          const ms = Date.parse(p.ts);
          if (Number.isFinite(ms)) {
            if (ms < minTs) minTs = ms;
            if (ms > maxTs) maxTs = ms;
          }
          if (p.value < minVal) minVal = p.value;
          if (p.value > maxVal) maxVal = p.value;
        }
      }

      const hasBounds = Number.isFinite(minTs) && Number.isFinite(minVal);
      if (hasBounds && maxVal - minVal < 1) {
        minVal -= 0.5;
        maxVal += 0.5;
      }
      const tsSpan = hasBounds ? Math.max(1, maxTs - minTs) : 1;
      const valSpan = hasBounds ? Math.max(0.1, maxVal - minVal) : 1;
      const unit = this.climateField === "humidity" ? " %" : " °C";

      const activeHighlight = this.hoveredClimateIeee ?? this.hoveredClimateChartIeee;

      return this.climateSeries.map((s, idx) => {
        const color = CLIMATE_COLORS[idx % CLIMATE_COLORS.length];
        const visible = !hidden.has(s.ieeeAddr);
        const roomLabel = s.room || s.friendlyName;
        const subLabel = s.room ? s.friendlyName : s.ieeeAddr;

        let linePath = "";
        let lastX = 0;
        let lastY = height / 2;
        if (visible && hasBounds && s.points.length > 0) {
          const coords = s.points
            .map((p) => {
              const ms = Date.parse(p.ts);
              if (!Number.isFinite(ms)) return null;
              const x = Math.round(((ms - minTs) / tsSpan) * width * 10) / 10;
              const y = Math.round((height - padY - ((p.value - minVal) / valSpan) * (height - padY * 2)) * 10) / 10;
              return { x, y };
            })
            .filter((pt): pt is { x: number; y: number } => pt !== null);

          if (coords.length === 1) {
            linePath = `M 0 ${coords[0].y} L ${width} ${coords[0].y}`;
            lastX = width;
            lastY = coords[0].y;
          } else if (coords.length > 1) {
            // Letzten bekannten Wert bis zum rechten Rand fortschreiben (Sample-and-Hold)
            const lastPt = coords[coords.length - 1];
            const extended = lastPt.x < width ? [...coords, { x: width, y: lastPt.y }] : coords;
            linePath = extended.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`).join(" ");
            lastX = extended[extended.length - 1].x;
            lastY = extended[extended.length - 1].y;
          }
        }

        let displayVal: number | null = s.points.length > 0 ? s.points[s.points.length - 1].value : null;
        if (visible && this.climateHoverTs !== null && s.points.length > 0) {
          let bestDiff = Infinity;
          for (const p of s.points) {
            const ms = Date.parse(p.ts);
            if (!Number.isFinite(ms)) continue;
            const diff = Math.abs(ms - this.climateHoverTs);
            if (diff < bestDiff) {
              bestDiff = diff;
              displayVal = p.value;
            }
          }
        }

        const currentValueLabel = displayVal !== null ? `${displayVal.toFixed(1).replace(".", ",")}${unit}` : "–";
        const dev = this.devices.find((d) => d.ieeeAddr === s.ieeeAddr);
        const dew = dev ? assessDeviceDewPoint(dev) : null;
        const isHighlighted = visible && activeHighlight === s.ieeeAddr;
        const itemClass = !visible
          ? "bg-base-200/40 border-base-content/5 opacity-45"
          : isHighlighted
          ? "bg-base-200 border-primary ring-2 ring-primary/50"
          : "bg-base-100 border-base-content/15";

        return {
          ieeeAddr: s.ieeeAddr,
          roomLabel,
          subLabel,
          color,
          dotStyle: `background-color: ${color}`,
          linePath,
          lastX,
          lastY,
          currentValueLabel,
          dewPointLabel: dew ? `Td ${dew.dewPoint.toFixed(1).replace(".", ",")} °C · ${dew.status}` : "",
          dewPointBadgeClass: dew?.badgeClass ?? "badge-ghost",
          hasDewPointInfo: dew !== null,
          visible,
          itemClass,
        };
      });
    },
    get climateVisibleLines(): ClimateChartLine[] {
      return this.climateLines.filter((l) => l.visible && l.linePath.length > 0);
    },
    get hasVisibleClimateLines(): boolean {
      return this.climateVisibleLines.length > 0;
    },
    get climateAxisMaxLabel(): string {
      const hidden = new Set(this.climateHiddenIeees);
      let max = -Infinity;
      for (const s of this.climateSeries) {
        if (hidden.has(s.ieeeAddr)) continue;
        for (const p of s.points) {
          if (p.value > max) max = p.value;
        }
      }
      if (!Number.isFinite(max)) return "";
      return this.climateField === "humidity" ? `${max.toFixed(0)}%` : `${max.toFixed(1)}°`;
    },
    get climateAxisMidLabel(): string {
      const hidden = new Set(this.climateHiddenIeees);
      let min = Infinity;
      let max = -Infinity;
      for (const s of this.climateSeries) {
        if (hidden.has(s.ieeeAddr)) continue;
        for (const p of s.points) {
          if (p.value < min) min = p.value;
          if (p.value > max) max = p.value;
        }
      }
      if (!Number.isFinite(min) || !Number.isFinite(max)) return "";
      const mid = (min + max) / 2;
      return this.climateField === "humidity" ? `${mid.toFixed(0)}%` : `${mid.toFixed(1)}°`;
    },
    get climateAxisMinLabel(): string {
      const hidden = new Set(this.climateHiddenIeees);
      let min = Infinity;
      for (const s of this.climateSeries) {
        if (hidden.has(s.ieeeAddr)) continue;
        for (const p of s.points) {
          if (p.value < min) min = p.value;
        }
      }
      if (!Number.isFinite(min)) return "";
      return this.climateField === "humidity" ? `${min.toFixed(0)}%` : `${min.toFixed(1)}°`;
    },
    get climateXStartLabel(): string {
      const hidden = new Set(this.climateHiddenIeees);
      let minTs = Infinity;
      for (const s of this.climateSeries) {
        if (hidden.has(s.ieeeAddr)) continue;
        for (const p of s.points) {
          const ms = Date.parse(p.ts);
          if (Number.isFinite(ms) && ms < minTs) minTs = ms;
        }
      }
      return Number.isFinite(minTs) ? formatShortTime(new Date(minTs).toISOString()) : "";
    },
    get climateXMidLabel(): string {
      const hidden = new Set(this.climateHiddenIeees);
      let minTs = Infinity;
      let maxTs = -Infinity;
      for (const s of this.climateSeries) {
        if (hidden.has(s.ieeeAddr)) continue;
        for (const p of s.points) {
          const ms = Date.parse(p.ts);
          if (Number.isFinite(ms)) {
            if (ms < minTs) minTs = ms;
            if (ms > maxTs) maxTs = ms;
          }
        }
      }
      if (!Number.isFinite(minTs) || !Number.isFinite(maxTs) || maxTs <= minTs) return "";
      return formatShortTime(new Date((minTs + maxTs) / 2).toISOString());
    },
    get climateXEndLabel(): string {
      const hidden = new Set(this.climateHiddenIeees);
      let maxTs = -Infinity;
      for (const s of this.climateSeries) {
        if (hidden.has(s.ieeeAddr)) continue;
        for (const p of s.points) {
          const ms = Date.parse(p.ts);
          if (Number.isFinite(ms) && ms > maxTs) maxTs = ms;
        }
      }
      return Number.isFinite(maxTs) ? formatShortTime(new Date(maxTs).toISOString()) : "";
    },
    get hasClimateHover(): boolean {
      return this.climateHoverX !== null;
    },
    get climateHoverLineX(): number {
      return this.climateHoverX ?? 0;
    },
    get climateHoverTimeLabel(): string {
      if (this.climateHoverTs === null) return "";
      return formatShortTime(new Date(this.climateHoverTs).toISOString());
    },
    get rulesTabLabel(): string {
      return `Regeln (${this.rules.length})`;
    },
    get eventsTabLabel(): string {
      return `Events (${this.events.length})`;
    },
    get hasRuleFilter(): boolean {
      return this.ruleFilterIeee !== null;
    },
    get ruleFilterLabel(): string {
      const dev = this.devices.find((d) => d.ieeeAddr === this.ruleFilterIeee);
      return dev ? dev.friendlyName : (this.ruleFilterIeee ?? "");
    },
    get filteredRules(): RuleDefinition[] {
      if (!this.ruleFilterIeee) {
        return this.rules;
      }
      const targetDev = this.devices.find((d) => d.ieeeAddr === this.ruleFilterIeee);
      return this.rules.filter(
        (r) =>
          r.match.ieee === "*" ||
          (!r.match.ieee && !r.match.room) ||
          r.match.ieee === this.ruleFilterIeee ||
          (targetDev?.room && r.match.room === targetDev.room),
      );
    },
    get hasFilteredRules(): boolean {
      return this.filteredRules.length > 0;
    },
    get hasNoFilteredRules(): boolean {
      return this.filteredRules.length === 0;
    },
    get logicBtnAnyClass(): string {
      return this.newRuleLogic === "any" ? "btn-primary" : "btn-ghost";
    },
    get logicBtnAllClass(): string {
      return this.newRuleLogic === "all" ? "btn-primary" : "btn-ghost";
    },
    get canRemoveCondition(): boolean {
      return this.newRuleConditions.length > 1;
    },
    get canRemoveAction(): boolean {
      return this.newRuleActions.length > 1;
    },
    get hasNoDevices(): boolean {
      return this.devices.length === 0;
    },
    get hasDevices(): boolean {
      return this.devices.length > 0;
    },
    get hasDeviceFilter(): boolean {
      return this.deviceFilter.trim().length > 0;
    },
    get filteredDevices(): ZigbeeDeviceInfo[] {
      const q = this.deviceFilter.trim().toLowerCase();
      if (!q) {
        return this.devices;
      }
      return this.devices.filter((d) =>
        [d.friendlyName, d.room, d.modelId, d.vendor, d.ieeeAddr]
          .some((field) => field.toLowerCase().includes(q))
      );
    },
    get hasNoFilteredDevices(): boolean {
      return this.devices.length > 0 && this.filteredDevices.length === 0;
    },
    get deviceFilterCountLabel(): string {
      return `${this.filteredDevices.length} / ${this.devices.length}`;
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
    get chartModalClass(): string {
      return this.selectedChartIeee !== null ? "modal-open" : "";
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
      return dev.room ? `${dev.friendlyName} · ${dev.room}` : dev.friendlyName;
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
    get pressureValues(): number[] {
      return this.historyPoints.map((p) => p.pressure).filter((v): v is number => typeof v === "number");
    },
    get occupancyValues(): number[] {
      return this.historyPoints
        .map((p) => (typeof p.occupancy === "boolean" ? (p.occupancy ? 1 : 0) : undefined))
        .filter((v): v is 0 | 1 => v === 0 || v === 1);
    },
    get chartShowsTemp(): boolean {
      const dev = this.devices.find((d) => d.ieeeAddr === this.selectedChartIeee);
      return Boolean(dev && this.hasTemp(dev)) || this.tempValues.length > 0;
    },
    get chartShowsHumidity(): boolean {
      const dev = this.devices.find((d) => d.ieeeAddr === this.selectedChartIeee);
      return Boolean(dev && this.hasHumidity(dev)) || this.humValues.length > 0;
    },
    get chartShowsPressure(): boolean {
      const dev = this.devices.find((d) => d.ieeeAddr === this.selectedChartIeee);
      return Boolean(dev && this.hasPressure(dev)) || this.pressureValues.length > 0;
    },
    get chartShowsOccupancy(): boolean {
      const dev = this.devices.find((d) => d.ieeeAddr === this.selectedChartIeee);
      return Boolean(dev && this.hasOccupancy(dev)) || this.occupancyValues.length > 0;
    },
    get chartShowsIllumination(): boolean {
      const dev = this.devices.find((d) => d.ieeeAddr === this.selectedChartIeee);
      return Boolean(dev && this.hasIllumination(dev)) || this.historyPoints.some((p) => Boolean(p.illumination));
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
    get hasPressurePoints(): boolean {
      return this.pressureValues.length > 0;
    },
    get hasNoPressurePoints(): boolean {
      return this.pressureValues.length === 0;
    },
    get hasOccupancyPoints(): boolean {
      return this.occupancyValues.length > 0;
    },
    get hasNoOccupancyPoints(): boolean {
      return this.occupancyValues.length === 0;
    },
    get occupancyCurrentLabel(): string {
      const dev = this.devices.find((d) => d.ieeeAddr === this.selectedChartIeee);
      if (dev && this.hasOccupancy(dev)) {
        return this.formatOccupancy(dev);
      }
      const vals = this.occupancyValues;
      if (vals.length === 0) return "–";
      return vals[vals.length - 1] === 1 ? "Bewegung" : "Ruhig";
    },
    get occupancyMotionCountLabel(): string {
      const triggers = this.historyPoints.filter((p) => p.occupancy === true).length;
      return `${triggers}x Bewegung`;
    },
    get occupancyLinePath(): string {
      return buildMotionPeaksPath(this.historyPoints, this.historyRange);
    },
    get occupancyAreaPath(): string {
      return "";
    },
    get occupancyLastX(): number {
      return buildSvgChart(this.occupancyValues).lastX;
    },
    get occupancyLastY(): number {
      return buildSvgChart(this.occupancyValues).lastY;
    },
    get occupancyTimeline(): ChartTimelineEntry[] {
      return this.historyPoints
        .filter((p) => typeof p.occupancy === "boolean")
        .slice(-12)
        .reverse()
        .map((p, idx) => ({
          key: `${p.ts}-${idx}`,
          timeLabel: formatShortTime(p.ts),
          label: p.occupancy ? "Bewegung erkannt" : "Ruhig",
          badgeClass: p.occupancy ? "badge-warning" : "badge-ghost",
        }));
    },
    get illuminationCurrentLabel(): string {
      const dev = this.devices.find((d) => d.ieeeAddr === this.selectedChartIeee);
      if (dev && this.hasIllumination(dev)) {
        return this.formatIllumination(dev);
      }
      const last = [...this.historyPoints].reverse().find((p) => Boolean(p.illumination));
      if (!last?.illumination) return "–";
      if (last.illumination === "dim") return "Dämmrig";
      if (last.illumination === "bright") return "Hell";
      if (last.illumination === "dark") return "Dunkel";
      return last.illumination;
    },
    get hasIlluminationPoints(): boolean {
      return this.historyPoints.some((p) => Boolean(p.illumination));
    },
    get hasNoIlluminationPoints(): boolean {
      return !this.hasIlluminationPoints;
    },
    get illuminationTimeline(): ChartTimelineEntry[] {
      return this.historyPoints
        .filter((p) => Boolean(p.illumination))
        .slice(-12)
        .reverse()
        .map((p, idx) => {
          const raw = p.illumination ?? "";
          const label = raw === "dim" ? "Dämmrig" : raw === "bright" ? "Hell" : raw === "dark" ? "Dunkel" : raw;
          return {
            key: `${p.ts}-${idx}`,
            timeLabel: formatShortTime(p.ts),
            label,
            badgeClass: raw === "bright" ? "badge-info" : raw === "dim" ? "badge-warning" : "badge-ghost",
          };
        });
    },
    get tempCurrentLabel(): string {
      if (this.tempHoverPoint) {
        return `${formatShortTime(this.tempHoverPoint.ts)} - ${this.tempHoverPoint.val.toFixed(1).replace(".", ",")}°C`;
      }
      const vals = this.tempValues;
      if (vals.length === 0) {
        return "– °C";
      }
      return `${vals[vals.length - 1].toFixed(1).replace(".", ",")} °C`;
    },
    get tempMinLabel(): string {
      const vals = this.tempValues;
      return vals.length === 0 ? "Min –" : `Min ${Math.min(...vals).toFixed(1)} °C`;
    },
    get tempMaxLabel(): string {
      const vals = this.tempValues;
      return vals.length === 0 ? "Max –" : `Max ${Math.max(...vals).toFixed(1)} °C`;
    },
    get tempLinePath(): string {
      return buildSvgChart(this.tempValues).line;
    },
    get tempAreaPath(): string {
      return buildSvgChart(this.tempValues).area;
    },
    get tempLastX(): number {
      return buildSvgChart(this.tempValues).lastX;
    },
    get tempLastY(): number {
      return buildSvgChart(this.tempValues).lastY;
    },
    get tempAxisMaxLabel(): string {
      const vals = this.tempValues;
      return vals.length === 0 ? "" : `${Math.max(...vals).toFixed(1)}°`;
    },
    get tempAxisMidLabel(): string {
      const vals = this.tempValues;
      if (vals.length === 0) return "";
      const mid = (Math.min(...vals) + Math.max(...vals)) / 2;
      return `${mid.toFixed(1)}°`;
    },
    get tempAxisMinLabel(): string {
      const vals = this.tempValues;
      return vals.length === 0 ? "" : `${Math.min(...vals).toFixed(1)}°`;
    },
    get humAxisMaxLabel(): string {
      const vals = this.humValues;
      return vals.length === 0 ? "" : `${Math.max(...vals).toFixed(0)}%`;
    },
    get humAxisMidLabel(): string {
      const vals = this.humValues;
      if (vals.length === 0) return "";
      const mid = (Math.min(...vals) + Math.max(...vals)) / 2;
      return `${mid.toFixed(0)}%`;
    },
    get humAxisMinLabel(): string {
      const vals = this.humValues;
      return vals.length === 0 ? "" : `${Math.min(...vals).toFixed(0)}%`;
    },
    get pressureAxisMaxLabel(): string {
      const vals = this.pressureValues;
      return vals.length === 0 ? "" : `${Math.max(...vals).toFixed(0)}`;
    },
    get pressureAxisMidLabel(): string {
      const vals = this.pressureValues;
      if (vals.length === 0) return "";
      const mid = (Math.min(...vals) + Math.max(...vals)) / 2;
      return `${mid.toFixed(0)}`;
    },
    get pressureAxisMinLabel(): string {
      const vals = this.pressureValues;
      return vals.length === 0 ? "" : `${Math.min(...vals).toFixed(0)}`;
    },
    get chartXStartLabel(): string {
      if (this.historyPoints.length === 0) return "";
      return formatShortTime(this.historyPoints[0].ts);
    },
    get chartXMidLabel(): string {
      if (this.historyPoints.length < 3) return "";
      const midIdx = Math.floor(this.historyPoints.length / 2);
      return formatShortTime(this.historyPoints[midIdx].ts);
    },
    get chartXEndLabel(): string {
      if (this.historyPoints.length === 0) return "";
      return formatShortTime(this.historyPoints[this.historyPoints.length - 1].ts);
    },
    get motionXStartLabel(): string {
      const rangeMsMap: Record<HistoryRange, number> = {
        "1h": 3600_000,
        "6h": 6 * 3600_000,
        "24h": 24 * 3600_000,
        "7d": 7 * 24 * 3600_000,
      };
      const ms = Date.now() - (rangeMsMap[this.historyRange] ?? 24 * 3600_000);
      return this.historyRange === "7d"
        ? new Date(ms).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })
        : formatShortTime(new Date(ms).toISOString());
    },
    get motionXMidLabel(): string {
      const rangeMsMap: Record<HistoryRange, number> = {
        "1h": 3600_000,
        "6h": 6 * 3600_000,
        "24h": 24 * 3600_000,
        "7d": 7 * 24 * 3600_000,
      };
      const ms = Date.now() - (rangeMsMap[this.historyRange] ?? 24 * 3600_000) / 2;
      return this.historyRange === "7d"
        ? new Date(ms).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })
        : formatShortTime(new Date(ms).toISOString());
    },
    get motionXEndLabel(): string {
      return "Jetzt";
    },
    get hasTempHover(): boolean {
      return this.tempHoverPoint !== null;
    },
    get tempHoverX(): number {
      return this.tempHoverPoint?.x ?? 0;
    },
    get tempHoverY(): number {
      return this.tempHoverPoint?.y ?? 0;
    },
    get humCurrentLabel(): string {
      if (this.humHoverPoint) {
        return `${formatShortTime(this.humHoverPoint.ts)} - ${this.humHoverPoint.val.toFixed(1).replace(".", ",")}%`;
      }
      const vals = this.humValues;
      if (vals.length === 0) {
        return "– %";
      }
      return `${vals[vals.length - 1].toFixed(1).replace(".", ",")} %`;
    },
    get humMinLabel(): string {
      const vals = this.humValues;
      return vals.length === 0 ? "Min –" : `Min ${Math.min(...vals).toFixed(1)} %`;
    },
    get humMaxLabel(): string {
      const vals = this.humValues;
      return vals.length === 0 ? "Max –" : `Max ${Math.max(...vals).toFixed(1)} %`;
    },
    get humLinePath(): string {
      return buildSvgChart(this.humValues).line;
    },
    get humAreaPath(): string {
      return buildSvgChart(this.humValues).area;
    },
    get humLastX(): number {
      return buildSvgChart(this.humValues).lastX;
    },
    get humLastY(): number {
      return buildSvgChart(this.humValues).lastY;
    },
    get hasHumHover(): boolean {
      return this.humHoverPoint !== null;
    },
    get humHoverX(): number {
      return this.humHoverPoint?.x ?? 0;
    },
    get humHoverY(): number {
      return this.humHoverPoint?.y ?? 0;
    },
    get pressureCurrentLabel(): string {
      if (this.pressureHoverPoint) {
        return `${formatShortTime(this.pressureHoverPoint.ts)} - ${this.pressureHoverPoint.val.toFixed(1).replace(".", ",")} hPa`;
      }
      const vals = this.pressureValues;
      if (vals.length === 0) {
        return "– hPa";
      }
      return `${vals[vals.length - 1].toFixed(1).replace(".", ",")} hPa`;
    },
    get pressureMinLabel(): string {
      const vals = this.pressureValues;
      return vals.length === 0 ? "Min –" : `Min ${Math.min(...vals).toFixed(1)} hPa`;
    },
    get pressureMaxLabel(): string {
      const vals = this.pressureValues;
      return vals.length === 0 ? "Max –" : `Max ${Math.max(...vals).toFixed(1)} hPa`;
    },
    get pressureLinePath(): string {
      return buildSvgChart(this.pressureValues).line;
    },
    get pressureAreaPath(): string {
      return buildSvgChart(this.pressureValues).area;
    },
    get pressureLastX(): number {
      return buildSvgChart(this.pressureValues).lastX;
    },
    get pressureLastY(): number {
      return buildSvgChart(this.pressureValues).lastY;
    },
    get hasPressureHover(): boolean {
      return this.pressureHoverPoint !== null;
    },
    get pressureHoverX(): number {
      return this.pressureHoverPoint?.x ?? 0;
    },
    get pressureHoverY(): number {
      return this.pressureHoverPoint?.y ?? 0;
    },
    get hasOccupancyHover(): boolean {
      return this.occupancyHoverX !== null;
    },
    get occupancyHoverLineX(): number {
      return this.occupancyHoverX ?? 0;
    },
    get occupancyHoverText(): string {
      return this.occupancyHoverLabel;
    },
    get chartTimeSpanLabel(): string {
      if (this.historyPoints.length === 0) {
        return "";
      }
      const first = this.formatTime(this.historyPoints[0].ts);
      const last = this.formatTime(this.historyPoints[this.historyPoints.length - 1].ts);
      return `${first} – ${last}`;
    },
    get chartPointsCountLabel(): string {
      const count = this.historyPoints.length;
      return count === 1 ? "1 Messpunkt" : `${count} Messpunkte`;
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
    async loadClimateHistory(): Promise<void> {
      this.climateLoading = true;
      this.climateHoverX = null;
      this.climateHoverTs = null;
      try {
        const res = await fetch(
          `./api/climate/history?range=${encodeURIComponent(this.climateRange)}&field=${encodeURIComponent(this.climateField)}`,
        );
        if (res.ok) {
          const data = (await res.json()) as { series: ClimateSeries[] };
          this.climateSeries = data.series;
        }
      } finally {
        this.climateLoading = false;
      }
    },
    async setClimateRange1h(): Promise<void> {
      this.climateRange = "1h";
      await this.loadClimateHistory();
    },
    async setClimateRange6h(): Promise<void> {
      this.climateRange = "6h";
      await this.loadClimateHistory();
    },
    async setClimateRange24h(): Promise<void> {
      this.climateRange = "24h";
      await this.loadClimateHistory();
    },
    async setClimateRange7d(): Promise<void> {
      this.climateRange = "7d";
      await this.loadClimateHistory();
    },
    async setClimateFieldTemp(): Promise<void> {
      this.climateField = "temperature";
      await this.loadClimateHistory();
    },
    async setClimateFieldHum(): Promise<void> {
      this.climateField = "humidity";
      await this.loadClimateHistory();
    },
    async setClimateFieldDew(): Promise<void> {
      this.climateField = "dew_point";
      await this.loadClimateHistory();
    },
    toggleClimateSeries(line: ClimateChartLine): void {
      if (this.climateHiddenIeees.includes(line.ieeeAddr)) {
        this.climateHiddenIeees = this.climateHiddenIeees.filter((id) => id !== line.ieeeAddr);
      } else {
        this.climateHiddenIeees = [...this.climateHiddenIeees, line.ieeeAddr];
      }
    },
    hoverClimateSeries(line: ClimateChartLine): void {
      this.hoveredClimateIeee = line.ieeeAddr;
    },
    clearClimateSeriesHover(): void {
      this.hoveredClimateIeee = null;
    },
    hasClimateSlot(idx: number): boolean {
      return idx < this.climateVisibleLines.length;
    },
    climateSlotPath(idx: number): string {
      return this.climateVisibleLines[idx]?.linePath ?? "";
    },
    climateSlotColor(idx: number): string {
      return this.climateVisibleLines[idx]?.color ?? "#f59e0b";
    },
    climateSlotLastX(idx: number): number {
      return this.climateVisibleLines[idx]?.lastX ?? 0;
    },
    climateSlotLastY(idx: number): number {
      return this.climateVisibleLines[idx]?.lastY ?? 0;
    },
    climateSlotStrokeWidth(idx: number): number {
      const line = this.climateVisibleLines[idx];
      if (!line) return 2.2;
      const active = this.hoveredClimateIeee ?? this.hoveredClimateChartIeee;
      if (!active) return 2.2;
      return line.ieeeAddr === active ? 4 : 1.6;
    },
    climateSlotOpacity(idx: number): number {
      const line = this.climateVisibleLines[idx];
      if (!line) return 1;
      const active = this.hoveredClimateIeee ?? this.hoveredClimateChartIeee;
      if (!active) return 1;
      return line.ieeeAddr === active ? 1 : 0.18;
    },
    climateSlotRadius(idx: number): number {
      const line = this.climateVisibleLines[idx];
      if (!line) return 3.5;
      const active = this.hoveredClimateIeee ?? this.hoveredClimateChartIeee;
      if (!active) return 3.5;
      return line.ieeeAddr === active ? 5.5 : 2.5;
    },
    onClimateChartMove(event: MouseEvent): void {
      const cursorX = resolveSvgCursorX(event, 640);
      const cursorY = resolveSvgCursorY(event, 200);
      if (cursorX === null) return;
      const hidden = new Set(this.climateHiddenIeees);
      let minTs = Infinity;
      let maxTs = -Infinity;
      let minVal = Infinity;
      let maxVal = -Infinity;
      for (const s of this.climateSeries) {
        if (hidden.has(s.ieeeAddr)) continue;
        for (const p of s.points) {
          const ms = Date.parse(p.ts);
          if (Number.isFinite(ms)) {
            if (ms < minTs) minTs = ms;
            if (ms > maxTs) maxTs = ms;
          }
          if (p.value < minVal) minVal = p.value;
          if (p.value > maxVal) maxVal = p.value;
        }
      }
      if (!Number.isFinite(minTs) || !Number.isFinite(maxTs) || !Number.isFinite(minVal)) return;
      if (maxVal - minVal < 1) {
        minVal -= 0.5;
        maxVal += 0.5;
      }
      this.climateHoverX = Math.round(cursorX * 10) / 10;
      const tsSpan = Math.max(1, maxTs - minTs);
      const valSpan = Math.max(0.1, maxVal - minVal);
      const hoverTs = minTs + (cursorX / 640) * tsSpan;
      this.climateHoverTs = hoverTs;

      if (cursorY !== null) {
        let bestIeee: string | null = null;
        let bestDist = 28;
        const height = 200;
        const padY = 12;
        for (const s of this.climateSeries) {
          if (hidden.has(s.ieeeAddr) || s.points.length === 0) continue;
          let nearestVal = s.points[0].value;
          let bestTsDiff = Infinity;
          for (const p of s.points) {
            const ms = Date.parse(p.ts);
            if (!Number.isFinite(ms)) continue;
            const diff = Math.abs(ms - hoverTs);
            if (diff < bestTsDiff) {
              bestTsDiff = diff;
              nearestVal = p.value;
            }
          }
          const y = height - padY - ((nearestVal - minVal) / valSpan) * (height - padY * 2);
          const distY = Math.abs(y - cursorY);
          if (distY < bestDist) {
            bestDist = distY;
            bestIeee = s.ieeeAddr;
          }
        }
        this.hoveredClimateChartIeee = bestIeee;
      }
    },
    clearClimateChartHover(): void {
      this.climateHoverX = null;
      this.climateHoverTs = null;
      this.hoveredClimateChartIeee = null;
    },

    openDeviceRules(device: ZigbeeDeviceInfo): void {
      this.ruleFilterIeee = device.ieeeAddr;
      this.newRuleIeee = device.ieeeAddr;
      this.activeTab = "rules";
    },

    clearRuleFilter(): void {
      this.ruleFilterIeee = null;
    },
    clearDeviceFilter(): void {
      this.deviceFilter = "";
    },

    setLogicAny(): void {
      this.newRuleLogic = "any";
    },
    setLogicAll(): void {
      this.newRuleLogic = "all";
    },
    addRuleCondition(): void {
      this.newRuleConditions.push({
        key: `c-${Date.now()}-${Math.random()}`,
        field: "temperature",
        op: "lt",
        value: "19",
      });
    },
    removeRuleCondition(cond: DraftCondition): void {
      if (this.newRuleConditions.length <= 1) {
        return;
      }
      this.newRuleConditions = this.newRuleConditions.filter((c) => c.key !== cond.key);
    },
    addEventmateAction(): void {
      this.newRuleActions.push({
        key: `a-${Date.now()}-${Math.random()}`,
        type: "eventmate",
        severity: "error",
        title: "",
        ieee: "",
        state: "ON",
      });
    },
    addZigbeeAction(): void {
      this.newRuleActions.push({
        key: `a-${Date.now()}-${Math.random()}`,
        type: "zigbee_command",
        severity: "error",
        title: "",
        ieee: this.devices[0]?.ieeeAddr ?? "",
        state: "ON",
      });
    },
    removeRuleAction(act: DraftAction): void {
      if (this.newRuleActions.length <= 1) {
        return;
      }
      this.newRuleActions = this.newRuleActions.filter((a) => a.key !== act.key);
    },
    isEventmateAction(act: DraftAction): boolean {
      return act.type === "eventmate";
    },
    isZigbeeAction(act: DraftAction): boolean {
      return act.type === "zigbee_command";
    },
    actionTypeLabel(act: DraftAction): string {
      return act.type === "eventmate" ? "Meldung → Eventmate" : "Schalten → Zigbee";
    },

    async createRule(): Promise<void> {
      const name = this.newRuleName.trim();
      const ieee = this.newRuleIeee.trim();
      const cooldownMinutes = Math.max(0, Number(this.newRuleCooldown) || 0);
      if (!name || !ieee) {
        return;
      }

      const conditions: RuleCondition[] = [];
      for (const draft of this.newRuleConditions) {
        const raw = draft.value.trim();
        if (!raw) {
          continue;
        }
        if (draft.op === "eq") {
          if (raw === "true" || raw === "false") {
            conditions.push({ field: draft.field, eq: raw === "true" });
            continue;
          }
          const num = Number(raw);
          conditions.push({ field: draft.field, eq: Number.isFinite(num) && draft.field !== "state" ? num : raw });
          continue;
        }
        const num = Number(raw);
        if (!Number.isFinite(num)) {
          continue;
        }
        conditions.push({ field: draft.field, [draft.op]: num });
      }
      if (conditions.length === 0) {
        return;
      }

      const actions: RuleDefinition["then"] = [];
      for (const act of this.newRuleActions) {
        if (act.type === "eventmate") {
          const firstField = conditions[0].field;
          const severity = act.severity === "info_push" ? "info" : act.severity;
          actions.push({
            type: "eventmate",
            severity,
            push: act.severity === "info_push" ? true : undefined,
            title: act.title.trim() || `${name} ausgelöst`,
            details: `{{friendlyName}} ({{room}}): ${firstField} = {{${firstField}}}`,
          });
          continue;
        }
        const target = act.ieee.trim() || ieee;
        actions.push({
          type: "zigbee_command",
          ieee: target,
          state: act.state,
        });
      }
      if (actions.length === 0) {
        return;
      }

      const rule: RuleDefinition = {
        id: this.editingRuleId ?? `rule-${Date.now()}`,
        name,
        enabled: this.editingRuleId ? this.editingRuleEnabled : true,
        match: { ieee },
        when: this.newRuleLogic === "all" ? { all: conditions } : { any: conditions },
        cooldownMinutes,
        then: actions,
      };

      this.busy = true;
      try {
        const res = await fetch("./api/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rule),
        });
        if (res.ok) {
          this.cancelEditRule();
          await this.refresh();
        }
      } finally {
        this.busy = false;
      }
    },

    startEditRule(rule: RuleDefinition): void {
      this.editingRuleId = rule.id;
      this.editingRuleEnabled = rule.enabled;
      this.newRuleName = rule.name;
      this.newRuleIeee = rule.match.ieee ?? "*";
      this.newRuleCooldown = String(rule.cooldownMinutes ?? 0);

      const hasAll = Array.isArray(rule.when.all) && rule.when.all.length > 0;
      this.newRuleLogic = hasAll ? "all" : "any";
      const rawConds = (hasAll ? rule.when.all : rule.when.any) ?? [];
      const mappedConds: DraftCondition[] = rawConds.map((c, idx) => {
        let op: DraftCondition["op"] = "gt";
        let val = "";
        if (c.gt !== undefined) {
          op = "gt";
          val = String(c.gt);
        } else if (c.lt !== undefined) {
          op = "lt";
          val = String(c.lt);
        } else if (c.gte !== undefined) {
          op = "gte";
          val = String(c.gte);
        } else if (c.lte !== undefined) {
          op = "lte";
          val = String(c.lte);
        } else if (c.eq !== undefined) {
          op = "eq";
          val = String(c.eq);
        }
        const field = (["temperature", "humidity", "pressure", "occupancy", "illumination", "state", "battery"].includes(c.field)
          ? c.field
          : "temperature") as DraftCondition["field"];
        return { key: `edit-c-${idx}-${Date.now()}`, field, op, value: val };
      });
      this.newRuleConditions = mappedConds.length > 0 ? mappedConds : [{ key: `c-${Date.now()}`, field: "temperature", op: "gt", value: "23" }];

      const mappedActions: DraftAction[] = rule.then.map((act, idx) => {
        if (act.type === "eventmate") {
          const actWithPush = act as { severity?: string; push?: boolean; title?: string };
          const sev = actWithPush.severity === "info" && actWithPush.push === true
            ? "info_push"
            : ((actWithPush.severity as DraftAction["severity"]) ?? "error");
          return {
            key: `edit-a-${idx}-${Date.now()}`,
            type: "eventmate",
            severity: sev,
            title: actWithPush.title ?? "",
            ieee: "",
            state: "ON",
          };
        }
        return {
          key: `edit-a-${idx}-${Date.now()}`,
          type: "zigbee_command",
          severity: "error",
          title: "",
          ieee: act.ieee ?? (this.devices[0]?.ieeeAddr ?? ""),
          state: (act.state as DraftAction["state"]) ?? "ON",
        };
      });
      this.newRuleActions = mappedActions.length > 0
        ? mappedActions
        : [{ key: `a-${Date.now()}`, type: "eventmate", severity: "error", title: "", ieee: "", state: "ON" }];
      globalThis.scrollTo({ top: 0, behavior: "smooth" });
    },

    cancelEditRule(): void {
      this.editingRuleId = null;
      this.editingRuleEnabled = true;
      this.newRuleName = "";
      this.newRuleCooldown = "15";
      this.newRuleLogic = "any";
      this.newRuleConditions = [{ key: `c-${Date.now()}`, field: "temperature", op: "gt", value: "23" }];
      this.newRuleActions = [{ key: `a-${Date.now()}`, type: "eventmate", severity: "error", title: "", ieee: "", state: "ON" }];
    },

    async toggleRuleEnabled(rule: RuleDefinition): Promise<void> {
      this.busy = true;
      try {
        await fetch("./api/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...rule, enabled: !rule.enabled }),
        });
        await this.refresh();
      } finally {
        this.busy = false;
      }
    },

    async deleteRule(rule: RuleDefinition): Promise<void> {
      this.busy = true;
      try {
        await fetch(`./api/rules/${encodeURIComponent(rule.id)}`, {
          method: "DELETE",
        });
        await this.refresh();
      } finally {
        this.busy = false;
      }
    },

    ruleBadgeClass(rule: RuleDefinition): string {
      return rule.enabled ? "badge-success" : "badge-ghost";
    },
    ruleStatusText(rule: RuleDefinition): string {
      return rule.enabled ? "Aktiv" : "Pausiert";
    },
    ruleToggleLabel(rule: RuleDefinition): string {
      return rule.enabled ? "Pausieren" : "Aktivieren";
    },
    ruleTargetLabel(rule: RuleDefinition): string {
      if (rule.match.room) {
        return `Raum: ${rule.match.room}`;
      }
      if (rule.match.ieee === "*" || (!rule.match.ieee && !rule.match.room)) {
        return "Alle Geräte (*)";
      }
      if (rule.match.ieee) {
        const dev = this.devices.find((d) => d.ieeeAddr === rule.match.ieee);
        return dev ? dev.friendlyName : rule.match.ieee;
      }
      return "Alle Geräte";
    },
    ruleConditionLabel(rule: RuleDefinition): string {
      const joiner = rule.when.all ? " UND " : " ODER ";
      return [...(rule.when.all ?? []), ...(rule.when.any ?? [])]
        .map((c) => {
          const label = formatFieldLabel(c.field);
          const unit = formatFieldUnit(c.field);
          if (c.gt !== undefined) {
            return `${label} > ${c.gt}${unit}`;
          }
          if (c.lt !== undefined) {
            return `${label} < ${c.lt}${unit}`;
          }
          if (c.gte !== undefined) {
            return `${label} ≥ ${c.gte}${unit}`;
          }
          if (c.lte !== undefined) {
            return `${label} ≤ ${c.lte}${unit}`;
          }
          return label;
        })
        .join(joiner);
    },
    ruleActionLabel(rule: RuleDefinition): string {
      if (rule.then.length === 0) {
        return "Keine Aktion";
      }
      return rule.then
        .map((act) => {
          if (act.type === "eventmate") {
            return act.title ? `Eventmate: ${act.title}` : "Eventmate-Meldung";
          }
          if (act.state) {
            return `Schalten: ${act.state}`;
          }
          return act.type;
        })
        .join(", ");
    },
    ruleCooldownLabel(rule: RuleDefinition): string {
      return `Cooldown ${rule.cooldownMinutes}m`;
    },

    async loadHistory(): Promise<void> {
      if (!this.selectedChartIeee) {
        this.historyPoints = [];
        return;
      }
      this.tempHoverPoint = null;
      this.humHoverPoint = null;
      this.pressureHoverPoint = null;
      this.occupancyHoverX = null;
      this.occupancyHoverLabel = "";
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
    closeMatterQr(): void {
      this.showMatterQr = false;
    },

    async toggleChart(device: ZigbeeDeviceInfo): Promise<void> {
      if (this.selectedChartIeee === device.ieeeAddr) {
        this.closeChart();
        return;
      }
      this.selectedChartIeee = device.ieeeAddr;
      await this.loadHistory();
    },

    onTempChartMove(event: MouseEvent): void {
      const cursorX = resolveSvgCursorX(event);
      if (cursorX === null) return;
      const tempPoints = this.historyPoints.filter((p) => typeof p.temperature === "number");
      const geom = buildSvgChart(
        tempPoints.map((p) => p.temperature as number),
        tempPoints.map((p) => p.ts),
      );
      this.tempHoverPoint = findNearestChartPoint(geom.points, cursorX);
    },
    clearTempChartHover(): void {
      this.tempHoverPoint = null;
    },
    onHumChartMove(event: MouseEvent): void {
      const cursorX = resolveSvgCursorX(event);
      if (cursorX === null) return;
      const humPoints = this.historyPoints.filter((p) => typeof p.humidity === "number");
      const geom = buildSvgChart(
        humPoints.map((p) => p.humidity as number),
        humPoints.map((p) => p.ts),
      );
      this.humHoverPoint = findNearestChartPoint(geom.points, cursorX);
    },
    clearHumChartHover(): void {
      this.humHoverPoint = null;
    },
    onPressureChartMove(event: MouseEvent): void {
      const cursorX = resolveSvgCursorX(event);
      if (cursorX === null) return;
      const pressurePoints = this.historyPoints.filter((p) => typeof p.pressure === "number");
      const geom = buildSvgChart(
        pressurePoints.map((p) => p.pressure as number),
        pressurePoints.map((p) => p.ts),
      );
      this.pressureHoverPoint = findNearestChartPoint(geom.points, cursorX);
    },
    clearPressureChartHover(): void {
      this.pressureHoverPoint = null;
    },
    onOccupancyChartMove(event: MouseEvent): void {
      const cursorX = resolveSvgCursorX(event);
      if (cursorX === null) return;
      const rangeMsMap: Record<HistoryRange, number> = {
        "1h": 3600_000,
        "6h": 6 * 3600_000,
        "24h": 24 * 3600_000,
        "7d": 7 * 24 * 3600_000,
      };
      const endMs = Date.now();
      const rangeMs = rangeMsMap[this.historyRange] ?? 24 * 3600_000;
      const startMs = endMs - rangeMs;
      const cursorMs = startMs + (cursorX / 320) * rangeMs;

      let nearMotionTs: string | null = null;
      let bestDist = Infinity;
      for (const p of this.historyPoints) {
        if (p.occupancy !== true) continue;
        const ms = Date.parse(p.ts);
        if (!Number.isFinite(ms)) continue;
        const px = ((ms - startMs) / rangeMs) * 320;
        const dist = Math.abs(px - cursorX);
        if (dist <= 8 && dist < bestDist) {
          bestDist = dist;
          nearMotionTs = p.ts;
        }
      }
      this.occupancyHoverX = Math.round(cursorX * 10) / 10;
      if (nearMotionTs) {
        this.occupancyHoverLabel = `${formatShortTime(nearMotionTs)} - Bewegung`;
      } else {
        this.occupancyHoverLabel = `${formatShortTime(new Date(cursorMs).toISOString())} - Ruhig`;
      }
    },
    clearOccupancyChartHover(): void {
      this.occupancyHoverX = null;
      this.occupancyHoverLabel = "";
    },
    closeChart(): void {
      this.selectedChartIeee = null;
      this.historyPoints = [];
      this.tempHoverPoint = null;
      this.humHoverPoint = null;
      this.pressureHoverPoint = null;
      this.occupancyHoverX = null;
      this.occupancyHoverLabel = "";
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

    async copyDeviceId(device: ZigbeeDeviceInfo): Promise<void> {
      try {
        await navigator.clipboard?.writeText(device.ieeeAddr);
        this.copiedIeee = device.ieeeAddr;
        setTimeout(() => {
          if (this.copiedIeee === device.ieeeAddr) {
            this.copiedIeee = null;
          }
        }, 1800);
      } catch {
        // Clipboard-API im aktuellen Kontext nicht verfügbar
      }
    },

    copyIdBtnLabel(device: ZigbeeDeviceInfo): string {
      return this.copiedIeee === device.ieeeAddr ? "Kopiert!" : "ID";
    },

    copyIdBtnClass(device: ZigbeeDeviceInfo): string {
      return this.copiedIeee === device.ieeeAddr ? "btn-success" : "btn-ghost";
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

    isPureSensor(device: ZigbeeDeviceInfo): boolean {
      const s = device.state ?? {};
      if (typeof s.state === "string") {
        return false;
      }
      return device.powerSource === "Battery" || typeof s.occupancy === "boolean" || typeof s.temperature === "number" ||
        typeof s.humidity === "number" || typeof s.pressure === "number";
    },
    showSwitchControls(device: ZigbeeDeviceInfo): boolean {
      return !this.isPureSensor(device);
    },
    deviceTypeBadge(device: ZigbeeDeviceInfo): string {
      return this.isPureSensor(device) ? "Sensor" : "Aktor";
    },
    deviceSubtitle(device: ZigbeeDeviceInfo): string {
      if (device.vendor && device.modelId) {
        return `${device.vendor} · ${device.modelId}`;
      }
      return device.ieeeAddr;
    },
    deviceOptionLabel(device: ZigbeeDeviceInfo): string {
      return device.room ? `${device.friendlyName} (${device.room})` : device.friendlyName;
    },
    hasTemp(device: ZigbeeDeviceInfo): boolean {
      return typeof device.state?.temperature === "number";
    },
    formatTemp(device: ZigbeeDeviceInfo): string {
      const val = device.state?.temperature;
      return typeof val === "number" ? `${val.toFixed(1)} °C` : "–";
    },
    hasHumidity(device: ZigbeeDeviceInfo): boolean {
      return typeof device.state?.humidity === "number";
    },
    formatHumidity(device: ZigbeeDeviceInfo): string {
      const val = device.state?.humidity;
      return typeof val === "number" ? `${val.toFixed(1)} %` : "–";
    },
    hasDewPoint(device: ZigbeeDeviceInfo): boolean {
      return assessDeviceDewPoint(device) !== null;
    },
    formatDewPoint(device: ZigbeeDeviceInfo): string {
      const res = assessDeviceDewPoint(device);
      return res ? `${res.dewPoint.toFixed(1).replace(".", ",")} °C` : "–";
    },
    dewPointStatusLabel(device: ZigbeeDeviceInfo): string {
      const res = assessDeviceDewPoint(device);
      return res ? `${res.status} · Δ ${res.spread.toFixed(1).replace(".", ",")} °C` : "";
    },
    dewPointBadgeClass(device: ZigbeeDeviceInfo): string {
      return assessDeviceDewPoint(device)?.badgeClass ?? "badge-ghost";
    },
    hasPressure(device: ZigbeeDeviceInfo): boolean {
      return typeof device.state?.pressure === "number";
    },
    formatPressure(device: ZigbeeDeviceInfo): string {
      const val = device.state?.pressure;
      return typeof val === "number" ? `${val.toFixed(1)} hPa` : "–";
    },
    hasSwitchState(device: ZigbeeDeviceInfo): boolean {
      return typeof device.state?.state === "string";
    },
    formatSwitchState(device: ZigbeeDeviceInfo): string {
      const val = device.state?.state;
      if (val === "ON") {
        return "An";
      }
      if (val === "OFF") {
        return "Aus";
      }
      return typeof val === "string" ? val : "–";
    },
    switchBadgeClass(device: ZigbeeDeviceInfo): string {
      return device.state?.state === "ON" ? "badge-success" : "badge-ghost";
    },
    onBtnClass(device: ZigbeeDeviceInfo): string {
      return device.state?.state === "ON" ? "btn-success" : "btn-outline btn-success";
    },
    offBtnClass(device: ZigbeeDeviceInfo): string {
      return device.state?.state === "OFF" ? "btn-neutral" : "btn-outline";
    },
    hasBrightness(device: ZigbeeDeviceInfo): boolean {
      return typeof device.state?.brightness === "number";
    },
    formatBrightness(device: ZigbeeDeviceInfo): string {
      const val = device.state?.brightness;
      return typeof val === "number" ? `${Math.round((val / 254) * 100)} %` : "–";
    },
    hasOccupancy(device: ZigbeeDeviceInfo): boolean {
      return typeof device.state?.occupancy === "boolean";
    },
    formatOccupancy(device: ZigbeeDeviceInfo): string {
      return device.state?.occupancy === true ? "Bewegung" : "Ruhig";
    },
    occupancyBadgeClass(device: ZigbeeDeviceInfo): string {
      return device.state?.occupancy === true ? "badge-warning" : "badge-ghost";
    },
    hasIllumination(device: ZigbeeDeviceInfo): boolean {
      return typeof device.state?.illumination === "string" && device.state.illumination.length > 0;
    },
    formatIllumination(device: ZigbeeDeviceInfo): string {
      const val = device.state?.illumination;
      if (val === "dim") return "Dämmrig";
      if (val === "bright") return "Hell";
      if (val === "dark") return "Dunkel";
      return typeof val === "string" ? val : "–";
    },
    hasNoMetrics(device: ZigbeeDeviceInfo): boolean {
      return !this.hasTemp(device) && !this.hasHumidity(device) && !this.hasPressure(device) &&
        !this.hasSwitchState(device) && !this.hasBrightness(device) && !this.hasOccupancy(device) &&
        !this.hasIllumination(device);
    },
    hasBattery(device: ZigbeeDeviceInfo): boolean {
      return typeof device.state?.battery === "number";
    },
    formatBattery(device: ZigbeeDeviceInfo): string {
      const val = device.state?.battery;
      return typeof val === "number" ? `Batterie ${Math.round(val)} %` : "";
    },
    batteryTextClass(device: ZigbeeDeviceInfo): string {
      const val = device.state?.battery;
      return typeof val === "number" && val <= 20 ? "text-error font-semibold" : "opacity-65";
    },
    hasLqi(device: ZigbeeDeviceInfo): boolean {
      return typeof device.state?.linkquality === "number";
    },
    formatLqi(device: ZigbeeDeviceInfo): string {
      const val = device.state?.linkquality;
      return typeof val === "number" ? `LQI ${Math.round(val)}` : "";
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
