/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assessDeviceDewPoint, CLIMATE_COLORS, formatShortTime, resolveSvgCursorX, resolveSvgCursorY } from "./climate-math.ts";
import type { ClimateChartLine, ClimateSeries, DewPointAssessment, HomemateState, ZigbeeDeviceInfo } from "./types.ts";

interface ClimateBounds {
  minTs: number;
  maxTs: number;
  minVal: number;
  maxVal: number;
  hasBounds: boolean;
}

function computeVisibleClimateBounds(series: ClimateSeries[], hiddenIeees: string[]): ClimateBounds {
  const hidden = new Set(hiddenIeees);
  let minTs = Infinity;
  let maxTs = -Infinity;
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (const s of series) {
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

  const hasBounds = Number.isFinite(minTs) && Number.isFinite(maxTs) && Number.isFinite(minVal) && Number.isFinite(maxVal);
  if (hasBounds && maxVal - minVal < 1) {
    minVal -= 0.5;
    maxVal += 0.5;
  }
  return { minTs, maxTs, minVal, maxVal, hasBounds };
}

export function createClimateMethods(): Partial<HomemateState> & ThisType<HomemateState> {
  return {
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
      const bounds = computeVisibleClimateBounds(this.climateSeries, this.climateHiddenIeees);
      const tsSpan = bounds.hasBounds ? Math.max(1, bounds.maxTs - bounds.minTs) : 1;
      const valSpan = bounds.hasBounds ? Math.max(0.1, bounds.maxVal - bounds.minVal) : 1;
      const unit = this.climateField === "humidity" ? " %" : " °C";
      const activeHighlight = this.hoveredClimateIeee ?? this.hoveredClimateChartIeee;

      return this.climateSeries.map((s, idx) => {
        const color = CLIMATE_COLORS[idx % CLIMATE_COLORS.length];
        const visible = !hidden.has(s.ieeeAddr);
        const dev = this.devices.find((d) => d.ieeeAddr === s.ieeeAddr);
        const room = (s.room || dev?.room || "").trim();
        const friendlyName = (s.friendlyName && s.friendlyName !== s.ieeeAddr ? s.friendlyName : dev?.friendlyName) || s.friendlyName || s.ieeeAddr;
        const roomLabel = room || friendlyName;
        const subLabel = room ? friendlyName : friendlyName !== s.ieeeAddr ? s.ieeeAddr : "";

        let linePath = "";
        let lastX = 0;
        let lastY = height / 2;
        if (visible && bounds.hasBounds && s.points.length > 0) {
          const coords = s.points
            .map((p) => {
              const ms = Date.parse(p.ts);
              if (!Number.isFinite(ms)) return null;
              const x = Math.round(((ms - bounds.minTs) / tsSpan) * width * 10) / 10;
              const y = Math.round((height - padY - ((p.value - bounds.minVal) / valSpan) * (height - padY * 2)) * 10) / 10;
              return { x, y };
            })
            .filter((pt): pt is { x: number; y: number } => pt !== null);

          if (coords.length === 1) {
            linePath = `M 0 ${coords[0].y} L ${width} ${coords[0].y}`;
            lastX = width;
            lastY = coords[0].y;
          } else if (coords.length > 1) {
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
      const { hasBounds, minTs } = computeVisibleClimateBounds(this.climateSeries, this.climateHiddenIeees);
      return hasBounds ? formatShortTime(new Date(minTs).toISOString()) : "";
    },
    get climateXMidLabel(): string {
      const { hasBounds, minTs, maxTs } = computeVisibleClimateBounds(this.climateSeries, this.climateHiddenIeees);
      if (!hasBounds || maxTs <= minTs) return "";
      return formatShortTime(new Date((minTs + maxTs) / 2).toISOString());
    },
    get climateXEndLabel(): string {
      const { hasBounds, maxTs } = computeVisibleClimateBounds(this.climateSeries, this.climateHiddenIeees);
      return hasBounds ? formatShortTime(new Date(maxTs).toISOString()) : "";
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
      const bounds = computeVisibleClimateBounds(this.climateSeries, this.climateHiddenIeees);
      if (!bounds.hasBounds) return;

      this.climateHoverX = Math.round(cursorX * 10) / 10;
      const tsSpan = Math.max(1, bounds.maxTs - bounds.minTs);
      const valSpan = Math.max(0.1, bounds.maxVal - bounds.minVal);
      const hoverTs = bounds.minTs + (cursorX / 640) * tsSpan;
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
          const y = height - padY - ((nearestVal - bounds.minVal) / valSpan) * (height - padY * 2);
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
  };
}
