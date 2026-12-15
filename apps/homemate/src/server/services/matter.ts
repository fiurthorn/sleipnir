/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Endpoint, Environment, ServerNode, VendorId } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { OccupancySensingServer } from "@matter/main/behaviors/occupancy-sensing";
import { HumiditySensorDevice } from "@matter/main/devices/humidity-sensor";
import { OccupancySensorDevice } from "@matter/main/devices/occupancy-sensor";
import { OnOffPlugInUnitDevice } from "@matter/main/devices/on-off-plug-in-unit";
import { TemperatureSensorDevice } from "@matter/main/devices/temperature-sensor";
import { OccupancySensing } from "@matter/main/clusters/occupancy-sensing";
import { AggregatorEndpoint } from "@matter/main/endpoints/aggregator";
import QRCode from "qrcode";
import type { DeviceCommand, HubStatus, ZigbeeDeviceInfo } from "../domain/types.ts";
import type { MatterConfig } from "./config.ts";

type CommandHandler = (ieeeAddr: string, command: DeviceCommand) => Promise<void>;

const BridgedTempDevice = TemperatureSensorDevice.with(BridgedDeviceBasicInformationServer);
const BridgedHumDevice = HumiditySensorDevice.with(BridgedDeviceBasicInformationServer);
const BridgedOccupancyDevice = OccupancySensorDevice.with(
  BridgedDeviceBasicInformationServer,
  OccupancySensingServer.with("PassiveInfrared"),
);
const BridgedOnOffDevice = OnOffPlugInUnitDevice.with(BridgedDeviceBasicInformationServer);

interface BridgedDeviceEntry {
  tempEndpoint?: Endpoint<typeof BridgedTempDevice>;
  humEndpoint?: Endpoint<typeof BridgedHumDevice>;
  occupancyEndpoint?: Endpoint<typeof BridgedOccupancyDevice>;
  onOffEndpoint?: Endpoint<typeof BridgedOnOffDevice>;
  suppressNextOnOffEvent: boolean;
}

function sanitizeId(ieeeAddr: string, suffix: string): string {
  return `${ieeeAddr.replace(/[^a-zA-Z0-9]/g, "")}_${suffix}`;
}

function formatHexId(value: number): string {
  return `0x${value.toString(16).toUpperCase().padStart(4, "0")}`;
}

export class HomemateMatterBridge {
  private serverNode: ServerNode | null = null;
  private aggregator: Endpoint<typeof AggregatorEndpoint> | null = null;
  private running = false;
  private lastError: string | null = null;
  private qrPairingCode: string | null = null;
  private manualPairingCode: string | null = null;
  private qrDataUrl: string | null = null;
  private readonly bridged = new Map<string, BridgedDeviceEntry>();

  constructor(
    private readonly config: MatterConfig,
    private readonly onCommand: CommandHandler,
  ) {}

  async start(initialDevices: ZigbeeDeviceInfo[]): Promise<void> {
    if (!this.config.enabled || this.running) {
      return;
    }

    try {
      // zigbee-herdsman setzt BigInt.prototype.toJSON und bricht damit @matter/general's BigInt-Serialisierung.
      const bigIntProto = BigInt.prototype as unknown as { toJSON?: unknown };
      if ("toJSON" in bigIntProto) {
        delete bigIntProto.toJSON;
      }

      await Deno.mkdir(this.config.storageDir, { recursive: true });
      Environment.default.vars.set("storage.path", this.config.storageDir);
      if (this.config.networkInterface) {
        Environment.default.vars.set("mdns.networkInterface", this.config.networkInterface);
      }
      Environment.default.vars.set("mdns.ipv4", true);

      const node = await ServerNode.create({
        id: "sleipnir-homemate",
        network: { port: this.config.port },
        commissioning: {
          passcode: this.config.passcode,
          discriminator: this.config.discriminator,
        },
        productDescription: {
          name: "Sleipnir Homemate Bridge",
          deviceType: AggregatorEndpoint.deviceType,
        },
        basicInformation: {
          vendorName: "Sleipnir",
          vendorId: VendorId(this.config.vendorId),
          nodeLabel: "Homemate Bridge",
          productName: "Homemate Zigbee Bridge",
          productId: this.config.productId,
          serialNumber: "sleipnir-homemate-01",
        },
      });

      const aggregator = new Endpoint(AggregatorEndpoint, { id: "aggregator" });
      await node.add(aggregator);

      this.serverNode = node;
      this.aggregator = aggregator;

      for (const device of initialDevices) {
        await this.syncDevice(device);
      }

      await node.start();
      this.running = true;
      this.lastError = null;

      const codes = node.state.commissioning.pairingCodes;
      this.qrPairingCode = codes.qrPairingCode;
      this.manualPairingCode = codes.manualPairingCode;
      this.qrDataUrl = await (QRCode as unknown as {
        toDataURL(text: string, opts: { margin: number; width: number }): Promise<string>;
      }).toDataURL(codes.qrPairingCode, { margin: 2, width: 220 });
    } catch (error) {
      this.running = false;
      this.lastError = error instanceof Error ? error.message : String(error);
      console.error("[Homemate] Matter-Bridge Start fehlgeschlagen:", error);
    }
  }

  async stop(): Promise<void> {
    if (!this.serverNode) {
      return;
    }
    try {
      await this.serverNode.close();
    } catch (error) {
      console.warn("[Homemate] Fehler beim Stoppen der Matter-Bridge:", error);
    } finally {
      this.serverNode = null;
      this.aggregator = null;
      this.running = false;
      this.bridged.clear();
    }
  }

  getStatus(): HubStatus["matter"] {
    return {
      enabled: this.config.enabled,
      running: this.running,
      commissioned: Boolean(this.serverNode?.lifecycle.isCommissioned),
      vendorId: formatHexId(this.config.vendorId),
      productId: formatHexId(this.config.productId),
      port: this.config.port,
      qrPairingCode: this.qrPairingCode,
      manualPairingCode: this.manualPairingCode,
      qrDataUrl: this.qrDataUrl,
      bridgedCount: this.bridged.size,
      lastError: this.lastError,
    };
  }

  async syncDevice(device: ZigbeeDeviceInfo): Promise<void> {
    if (!this.aggregator) {
      return;
    }

    const entry = this.bridged.get(device.ieeeAddr) ?? { suppressNextOnOffEvent: false };
    this.bridged.set(device.ieeeAddr, entry);

    const roomLabel = device.room?.trim() || device.ieeeAddr;
    const baseName = device.friendlyName === device.ieeeAddr ? device.ieeeAddr : `${device.friendlyName} (${roomLabel})`;
    const label = baseName.slice(0, 32);
    const state = device.state ?? {};

    if (typeof state.temperature === "number") {
      const measuredValue = Math.round(state.temperature * 100);
      if (!entry.tempEndpoint) {
        const ep = new Endpoint(BridgedTempDevice, {
          id: sanitizeId(device.ieeeAddr, "temp"),
          bridgedDeviceBasicInformation: {
            nodeLabel: label,
            vendorName: device.vendor.slice(0, 32),
            productName: device.modelId.slice(0, 32),
            serialNumber: device.ieeeAddr.slice(0, 32),
            uniqueId: sanitizeId(device.ieeeAddr, "temp"),
            reachable: true,
          },
          temperatureMeasurement: {
            measuredValue,
            minMeasuredValue: -5000,
            maxMeasuredValue: 10000,
          },
        });
        await this.aggregator.add(ep);
        entry.tempEndpoint = ep;
      } else {
        await entry.tempEndpoint.set({
          bridgedDeviceBasicInformation: { nodeLabel: label, reachable: true },
          temperatureMeasurement: { measuredValue },
        });
      }
    }

    if (typeof state.humidity === "number") {
      const measuredValue = Math.round(state.humidity * 100);
      const humBaseName = device.friendlyName === device.ieeeAddr ? `${device.ieeeAddr} Feuchte` : `${device.friendlyName} Feuchte (${roomLabel})`;
      const humLabel = humBaseName.slice(0, 32);
      if (!entry.humEndpoint) {
        const ep = new Endpoint(BridgedHumDevice, {
          id: sanitizeId(device.ieeeAddr, "hum"),
          bridgedDeviceBasicInformation: {
            nodeLabel: humLabel,
            vendorName: device.vendor.slice(0, 32),
            productName: device.modelId.slice(0, 32),
            serialNumber: device.ieeeAddr.slice(0, 32),
            uniqueId: sanitizeId(device.ieeeAddr, "hum"),
            reachable: true,
          },
          relativeHumidityMeasurement: {
            measuredValue,
            minMeasuredValue: 0,
            maxMeasuredValue: 10000,
          },
        });
        await this.aggregator.add(ep);
        entry.humEndpoint = ep;
      } else {
        await entry.humEndpoint.set({
          bridgedDeviceBasicInformation: { nodeLabel: humLabel, reachable: true },
          relativeHumidityMeasurement: { measuredValue },
        });
      }
    }

    if (typeof state.occupancy === "boolean") {
      const occupied = state.occupancy;
      if (!entry.occupancyEndpoint) {
        const ep = new Endpoint(BridgedOccupancyDevice, {
          id: sanitizeId(device.ieeeAddr, "occupancy"),
          bridgedDeviceBasicInformation: {
            nodeLabel: label,
            vendorName: device.vendor.slice(0, 32),
            productName: device.modelId.slice(0, 32),
            serialNumber: device.ieeeAddr.slice(0, 32),
            uniqueId: sanitizeId(device.ieeeAddr, "occupancy"),
            reachable: true,
          },
          occupancySensing: {
            occupancy: { occupied },
            occupancySensorType: OccupancySensing.OccupancySensorType.Pir,
            occupancySensorTypeBitmap: { pir: true },
          },
        });
        await this.aggregator.add(ep);
        entry.occupancyEndpoint = ep;
      } else {
        await entry.occupancyEndpoint.set({
          bridgedDeviceBasicInformation: { nodeLabel: label, reachable: true },
          occupancySensing: { occupancy: { occupied } },
        });
      }
    }

    if (typeof state.state === "string") {
      const isOn = state.state.toUpperCase() === "ON";
      if (!entry.onOffEndpoint) {
        const ep = new Endpoint(BridgedOnOffDevice, {
          id: sanitizeId(device.ieeeAddr, "onoff"),
          bridgedDeviceBasicInformation: {
            nodeLabel: label,
            vendorName: device.vendor.slice(0, 32),
            productName: device.modelId.slice(0, 32),
            serialNumber: device.ieeeAddr.slice(0, 32),
            uniqueId: sanitizeId(device.ieeeAddr, "onoff"),
            reachable: true,
          },
          onOff: { onOff: isOn },
        });
        await this.aggregator.add(ep);
        const events = ep.events as unknown as {
          onOff: { onOff$Changed: { on: (cb: (val: boolean) => void) => void } };
        };
        events.onOff.onOff$Changed.on((val: boolean) => {
          if (entry.suppressNextOnOffEvent) {
            entry.suppressNextOnOffEvent = false;
            return;
          }
          void this.onCommand(device.ieeeAddr, { state: val ? "ON" : "OFF" });
        });
        entry.onOffEndpoint = ep;
      } else {
        const currentOn = (entry.onOffEndpoint.state as unknown as { onOff: { onOff: boolean } }).onOff.onOff;
        if (currentOn !== isOn) {
          entry.suppressNextOnOffEvent = true;
          await entry.onOffEndpoint.set({
            bridgedDeviceBasicInformation: { nodeLabel: label, reachable: true },
            onOff: { onOff: isOn },
          });
        }
      }
    }
  }
}
