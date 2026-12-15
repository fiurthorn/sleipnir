/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { buildMotionPeaksPath, buildSvgChart, findNearestChartPoint, formatShortTime, HISTORY_RANGE_MS, resolveSvgCursorX } from "./climate-math.ts";
import type { ChartTimelineEntry, HistoryPoint, HistoryRange, HomemateState, ZigbeeDeviceInfo } from "./types.ts";

export function createHistoryChartMethods(): Partial<HomemateState> & ThisType<HomemateState> {
  return {
    get hasOpenChart(): boolean {
      return this.selectedChartIeee !== null;
    },
    get chartModalClass(): string {
      return this.selectedChartIeee !== null ? "modal-open" : "";
    },
    get selectedChartDeviceLabel(): string {
      const dev = this.devices.find((d) => d.ieeeAddr === this.selectedChartIeee);
      if (!dev) return "";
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
      if (vals.length === 0) return "– °C";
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
      const ms = Date.now() - (HISTORY_RANGE_MS[this.historyRange] ?? 24 * 3600_000);
      return this.historyRange === "7d"
        ? new Date(ms).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })
        : formatShortTime(new Date(ms).toISOString());
    },
    get motionXMidLabel(): string {
      const ms = Date.now() - (HISTORY_RANGE_MS[this.historyRange] ?? 24 * 3600_000) / 2;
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
      if (vals.length === 0) return "– %";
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
      if (vals.length === 0) return "– hPa";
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
      if (this.historyPoints.length === 0) return "";
      const first = this.formatTime(this.historyPoints[0].ts);
      const last = this.formatTime(this.historyPoints[this.historyPoints.length - 1].ts);
      return `${first} – ${last}`;
    },
    get chartPointsCountLabel(): string {
      const count = this.historyPoints.length;
      return count === 1 ? "1 Messpunkt" : `${count} Messpunkte`;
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
      const endMs = Date.now();
      const rangeMs = HISTORY_RANGE_MS[this.historyRange] ?? 24 * 3600_000;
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
      this.occupancyHoverLabel = nearMotionTs
        ? `${formatShortTime(nearMotionTs)} - Bewegung`
        : `${formatShortTime(new Date(cursorMs).toISOString())} - Ruhig`;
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
  };
}
