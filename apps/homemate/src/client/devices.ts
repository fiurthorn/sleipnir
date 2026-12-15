/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assessDeviceDewPoint } from "./climate-math.ts";
import type { HomemateState, ZigbeeDeviceInfo } from "./types.ts";

export function createDevicesMethods(): Partial<HomemateState> & ThisType<HomemateState> {
  return {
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
      if (!q) return this.devices;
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
    get hasConfirmOffDevice(): boolean {
      return this.confirmOffDevice !== null;
    },
    get confirmModalClass(): string {
      return this.confirmOffDevice !== null ? "modal-open" : "";
    },
    get confirmOffMessage(): string {
      if (!this.confirmOffDevice) return "";
      return `Möchtest du „${this.confirmOffDevice.friendlyName}“ wirklich ausschalten?`;
    },

    clearDeviceFilter(): void {
      this.deviceFilter = "";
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
      if (!friendlyName) return;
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
      if (!target) return;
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
      if (typeof s.state === "string") return false;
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
      if (val === "ON") return "An";
      if (val === "OFF") return "Aus";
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
  };
}
