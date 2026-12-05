/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerThemeStore } from "@sleipnir/client";
import type { AlpineInstance } from "@sleipnir/client";
import type { SleipnirEvent, SleipnirEventSeverity, SleipnirEventStatus } from "@sleipnir/core";

interface TelemetrySample {
  ts: string;
  hostname: string;
  load1: number;
  load5: number;
  load15: number;
  cpuCount: number;
  memTotalMb: number;
  memUsedMb: number;
  memPercent: number;
  diskMount: string;
  diskTotalGb: number;
  diskUsedGb: number;
  diskPercent: number;
}

interface EventCounts {
  open: number;
  acknowledged: number;
  archived: number;
  criticalOpen: number;
  errorOpen: number;
}

interface NotemateBoard {
  id: string;
  title: string;
  columns: string[];
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

interface EventmateState {
  events: SleipnirEvent[];
  counts: EventCounts;
  telemetry: TelemetrySample | null;
  statusFilter: "all" | SleipnirEventStatus;
  severityFilter: "all" | SleipnirEventSeverity;
  sseConnected: boolean;
  pushSupported: boolean;
  pushSubscribed: boolean;
  pushBusy: boolean;
  pushHint: string;
  swRegistration: ServiceWorkerRegistration | null;
  kanbanBoards: NotemateBoard[];
  kanbanEventId: string;
  kanbanBoardId: string;
  kanbanColumn: string;
  kanbanTitle: string;
  kanbanBusy: boolean;
  kanbanError: string;
  readonly filteredEvents: SleipnirEvent[];
  readonly selectedBoardColumns: string[];
  init(): Promise<void>;
  severityBadgeClass(severity: SleipnirEventSeverity): string;
  formatTimestamp(iso: string): string;
  setStatusFilter(status: "all" | SleipnirEventStatus): void;
  refreshAll(refreshTelemetry?: boolean): Promise<void>;
  loadEvents(): Promise<void>;
  loadTelemetry(refresh: boolean): Promise<void>;
  connectEventStream(): void;
  setEventStatus(id: string, status: SleipnirEventStatus): Promise<void>;
  deleteEvent(id: string): Promise<void>;
  clearArchived(): Promise<void>;
  initPushState(): Promise<void>;
  togglePushSubscription(): Promise<void>;
  sendTestPush(): Promise<void>;
  openKanbanDialog(ev: SleipnirEvent): Promise<void>;
  onBoardChange(): void;
  closeKanbanDialog(): void;
  submitKanbanCard(): Promise<void>;
}

function registerEventmate(): void {
  const Alpine = (globalThis as unknown as { Alpine?: AlpineInstance }).Alpine;
  if (!Alpine) {
    return;
  }

  registerThemeStore(Alpine);
  registerDialogSystem(Alpine);
  registerMateSwitcher(Alpine);

  Alpine.data("eventmate", (): EventmateState => ({
    events: [] as SleipnirEvent[],
    counts: { open: 0, acknowledged: 0, archived: 0, criticalOpen: 0, errorOpen: 0 } as EventCounts,
    telemetry: null as TelemetrySample | null,
    statusFilter: "open" as "all" | SleipnirEventStatus,
    severityFilter: "all" as "all" | SleipnirEventSeverity,
    sseConnected: false,
    pushSupported: false,
    pushSubscribed: false,
    pushBusy: false,
    pushHint: "",
    swRegistration: null as ServiceWorkerRegistration | null,
    kanbanBoards: [] as NotemateBoard[],
    kanbanEventId: "",
    kanbanBoardId: "",
    kanbanColumn: "",
    kanbanTitle: "",
    kanbanBusy: false,
    kanbanError: "",

    async init() {
      await Promise.all([this.loadEvents(), this.loadTelemetry(false), this.initPushState()]);
      this.connectEventStream();
    },

    get filteredEvents(): SleipnirEvent[] {
      return this.events.filter((ev) => {
        if (this.statusFilter !== "all" && ev.status !== this.statusFilter) return false;
        if (this.severityFilter !== "all" && ev.severity !== this.severityFilter) return false;
        return true;
      });
    },

    get selectedBoardColumns(): string[] {
      const board = this.kanbanBoards.find((b) => b.id === this.kanbanBoardId);
      return board ? board.columns : [];
    },

    severityBadgeClass(severity: SleipnirEventSeverity): string {
      switch (severity) {
        case "critical":
          return "badge-error";
        case "error":
          return "badge-error badge-outline";
        case "warning":
          return "badge-warning";
        default:
          return "badge-info badge-outline";
      }
    },

    formatTimestamp(iso: string): string {
      try {
        return new Date(iso).toLocaleString("de-DE", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        });
      } catch {
        return iso;
      }
    },

    setStatusFilter(status: "all" | SleipnirEventStatus) {
      this.statusFilter = status;
    },

    async refreshAll(refreshTelemetry = false) {
      await Promise.all([this.loadEvents(), this.loadTelemetry(refreshTelemetry)]);
    },

    async loadEvents() {
      try {
        const res = await fetch("./api/events");
        if (!res.ok) return;
        const data = (await res.json()) as { events: SleipnirEvent[]; counts: EventCounts };
        this.events = data.events ?? [];
        if (data.counts) this.counts = data.counts;
      } catch {
        // ignore transient network error
      }
    },

    async loadTelemetry(refresh: boolean) {
      try {
        const res = await fetch(`./api/telemetry${refresh ? "?refresh=1" : ""}`);
        if (!res.ok) return;
        const data = (await res.json()) as { current: TelemetrySample };
        this.telemetry = data.current ?? null;
      } catch {
        // ignore
      }
    },

    connectEventStream() {
      if (typeof EventSource === "undefined") return;
      const es = new EventSource("./api/events/stream");
      es.onopen = () => {
        this.sseConnected = true;
      };
      es.onerror = () => {
        this.sseConnected = false;
      };
      const reload = () => {
        void this.loadEvents();
      };
      es.addEventListener("event:created", reload);
      es.addEventListener("event:updated", reload);
      es.addEventListener("event:deleted", reload);
      es.addEventListener("event:cleared", reload);
    },

    async setEventStatus(id: string, status: SleipnirEventStatus) {
      const res = await fetch(`./api/events/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        await this.loadEvents();
      }
    },

    async deleteEvent(id: string) {
      const res = await fetch(`./api/events/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        await this.loadEvents();
      }
    },

    async clearArchived() {
      const res = await fetch("./api/events/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "archived" }),
      });
      if (res.ok) {
        await this.loadEvents();
      }
    },

    async initPushState() {
      if (!("serviceWorker" in navigator) || !("PushManager" in globalThis)) {
        this.pushSupported = false;
        this.pushHint = "Web Push wird von diesem Browser oder Kontext (HTTPS erforderlich) nicht unterstützt.";
        return;
      }
      this.pushSupported = true;
      try {
        const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
        this.swRegistration = reg;
        const sub = await reg.pushManager.getSubscription();
        this.pushSubscribed = Boolean(sub);
      } catch (err) {
        this.pushHint = `Service Worker konnte nicht registriert werden: ${err instanceof Error ? err.message : String(err)}`;
      }
    },

    async togglePushSubscription() {
      if (!this.swRegistration || this.pushBusy) return;
      this.pushBusy = true;
      this.pushHint = "";
      try {
        const existing = await this.swRegistration.pushManager.getSubscription();
        if (existing) {
          await fetch("./api/push/unsubscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: existing.endpoint }),
          });
          await existing.unsubscribe();
          this.pushSubscribed = false;
          return;
        }

        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          this.pushHint = "Benachrichtigungsberechtigung wurde nicht erteilt.";
          return;
        }

        const cfgRes = await fetch("./api/push/config");
        const cfg = (await cfgRes.json()) as { publicKey: string };
        const sub = await this.swRegistration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(cfg.publicKey),
        });
        const json = sub.toJSON();
        const saveRes = await fetch("./api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: sub.endpoint,
            keys: json.keys,
            userAgent: navigator.userAgent,
          }),
        });
        if (saveRes.ok) {
          this.pushSubscribed = true;
        }
      } catch (err) {
        this.pushHint = `Push-Aktivierung fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`;
      } finally {
        this.pushBusy = false;
      }
    },

    async sendTestPush() {
      this.pushBusy = true;
      try {
        await fetch("./api/push/test", { method: "POST" });
      } finally {
        this.pushBusy = false;
      }
    },

    async openKanbanDialog(ev: SleipnirEvent) {
      this.kanbanEventId = ev.id;
      this.kanbanTitle = `[${ev.source}] ${ev.title}`;
      this.kanbanError = "";
      const dlg = document.getElementById("event-kanban-dialog") as HTMLDialogElement | null;
      dlg?.showModal();

      if (this.kanbanBoards.length === 0) {
        try {
          const res = await fetch("./api/kanban/boards");
          const data = (await res.json()) as { boards?: NotemateBoard[]; error?: string };
          if (!res.ok) {
            this.kanbanError = data.error ?? "Notemate-Boards konnten nicht geladen werden.";
            return;
          }
          this.kanbanBoards = data.boards ?? [];
        } catch {
          this.kanbanError = "Notemate nicht erreichbar.";
          return;
        }
      }

      if (this.kanbanBoards.length > 0 && !this.kanbanBoardId) {
        this.kanbanBoardId = this.kanbanBoards[0].id;
        this.kanbanColumn = this.kanbanBoards[0].columns[0] ?? "";
      }
    },

    onBoardChange() {
      const board = this.kanbanBoards.find((b) => b.id === this.kanbanBoardId);
      this.kanbanColumn = board?.columns[0] ?? "";
    },

    closeKanbanDialog() {
      const dlg = document.getElementById("event-kanban-dialog") as HTMLDialogElement | null;
      dlg?.close();
    },

    async submitKanbanCard() {
      if (!this.kanbanEventId || !this.kanbanBoardId || !this.kanbanTitle.trim()) return;
      this.kanbanBusy = true;
      this.kanbanError = "";
      try {
        const res = await fetch(`./api/events/${encodeURIComponent(this.kanbanEventId)}/kanban`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            boardId: this.kanbanBoardId,
            column: this.kanbanColumn,
            title: this.kanbanTitle.trim(),
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          this.kanbanError = data.error ?? "Karte konnte nicht erstellt werden.";
          return;
        }
        this.closeKanbanDialog();
        await this.loadEvents();
      } catch {
        this.kanbanError = "Netzwerkfehler beim Erstellen der Karte.";
      } finally {
        this.kanbanBusy = false;
      }
    },
  }));
}

document.addEventListener("alpine:init", () => {
  registerEventmate();
});
