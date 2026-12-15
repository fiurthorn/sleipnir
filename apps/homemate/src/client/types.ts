/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { AlpineInstance } from "@sleipnir/client";

export type HistoryRange = "1h" | "6h" | "24h" | "7d";
export type ActiveTab = "devices" | "climate" | "rules" | "events";
export type ClimateField = "temperature" | "humidity" | "dew_point";

export interface HubStatus {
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

export interface ZigbeeDeviceInfo {
  ieeeAddr: string;
  friendlyName: string;
  room: string;
  vendor: string;
  modelId: string;
  powerSource?: string;
  state: Record<string, unknown>;
}

export interface TelemetryEvent {
  id: string;
  ts: string;
  ieeeAddr: string;
  friendlyName: string;
  type: string;
  metrics: Record<string, unknown>;
}

export interface HistoryPoint {
  ts: string;
  temperature?: number;
  humidity?: number;
  pressure?: number;
  occupancy?: boolean;
  illumination?: string;
  state?: string;
}

export interface ClimateSeriesPoint {
  ts: string;
  value: number;
}

export interface ClimateSeries {
  ieeeAddr: string;
  friendlyName: string;
  room: string;
  label: string;
  points: ClimateSeriesPoint[];
}

export interface ClimateChartLine {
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

export interface DewPointAssessment {
  dewPoint: number;
  spread: number;
  status: "OK" | "Lüften" | "Kritisch";
  badgeClass: string;
}

export interface ChartTimelineEntry {
  key: string;
  timeLabel: string;
  label: string;
  badgeClass: string;
}

export interface RuleCondition {
  field: string;
  gt?: number;
  lt?: number;
  gte?: number;
  lte?: number;
  eq?: string | number | boolean;
}

export interface DraftCondition {
  key: string;
  field: "temperature" | "humidity" | "pressure" | "occupancy" | "illumination" | "state" | "battery";
  op: "gt" | "lt" | "gte" | "lte" | "eq";
  value: string;
}

export interface DraftAction {
  key: string;
  type: "eventmate" | "zigbee_command";
  severity: "error" | "critical" | "warning" | "info" | "info_push";
  title: string;
  ieee: string;
  state: "ON" | "OFF" | "TOGGLE";
}

export interface RuleDefinition {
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

export interface AlpineThemeStore {
  mode: "dark" | "light";
}

export interface HomemateAlpine extends AlpineInstance {
  $persist<T>(initial: T): { as(key: string): T };
}

export interface SvgChartPoint {
  x: number;
  y: number;
  ts: string;
  val: number;
}

export interface SvgChartGeometry {
  line: string;
  area: string;
  lastX: number;
  lastY: number;
  points: SvgChartPoint[];
}

export interface HomemateState {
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

/**
 * Combines multiple object descriptors while preserving reactive getters and setters.
 */
export function mergeDescriptors<T>(...sources: object[]): T {
  const target: Record<string, unknown> = {};
  for (const src of sources) {
    Object.defineProperties(target, Object.getOwnPropertyDescriptors(src));
  }
  return target as T;
}
