/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { LOGO_WORDMARK, LOGO_WORDMARK_LIGHT, MateSwitcher, ThemeToggle } from "@sleipnir/core";

export const EventPage = () => {
  return (
    <div class="flex flex-col min-h-dvh">
      <MateSwitcher current="event" />

      <div x-data="eventmate" class="max-w-5xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-5 flex-1">
        {/* Header */}
        <header class="flex flex-wrap justify-between items-center gap-3 border-b border-base-content/15 pb-4">
          <div class="flex items-center gap-2.5">
            <img
              src={LOGO_WORDMARK}
              alt="fiurthorn"
              class="h-7 sm:h-8 w-auto"
              x-show="$store.theme.mode === 'dark'"
              style="display: none;"
            />
            <img
              src={LOGO_WORDMARK_LIGHT}
              alt="fiurthorn"
              class="h-7 sm:h-8 w-auto"
              x-show="$store.theme.mode !== 'dark'"
            />
            <span class="badge badge-primary badge-outline font-mono text-xs">Eventmate</span>
            <span
              class="badge badge-xs font-mono"
              x-bind:class="sseConnected ? 'badge-success badge-outline' : 'badge-ghost'"
              x-text="sseConnected ? 'Live' : 'Polling'"
            />
          </div>

          <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              class="btn btn-xs sm:btn-sm gap-1.5"
              x-bind:class="pushSubscribed ? 'btn-success btn-outline' : 'btn-primary'"
              x-bind:disabled="pushBusy || !pushSupported"
              x-on:click="togglePushSubscription()"
              title="Hintergrund-Benachrichtigungen für dieses Gerät umschalten"
            >
              <span x-show="pushBusy" class="loading loading-spinner loading-xs" style="display: none;" />
              <span x-text="pushSubscribed ? '🔔 Push aktiv' : '🔕 Push aktivieren'" />
            </button>

            <button
              x-show="pushSubscribed"
              type="button"
              class="btn btn-xs sm:btn-sm btn-ghost border border-base-content/15"
              x-bind:disabled="pushBusy"
              x-on:click="sendTestPush()"
              title="Test-Benachrichtigung senden"
              style="display: none;"
            >
              Test-Push
            </button>

            <button
              type="button"
              class="btn btn-xs sm:btn-sm btn-ghost btn-square"
              x-on:click="refreshAll(true)"
              title="Telemetrie & Events aktualisieren"
            >
              ↻
            </button>

            <ThemeToggle />
          </div>
        </header>

        {/* Push-Hinweis falls Browser nicht unterstützt oder blockiert */}
        <div x-show="pushHint" class="alert alert-info text-xs py-2.5" style="display: none;">
          <span x-text="pushHint" />
        </div>

        {/* Host-Telemetrie */}
        <section class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="card bg-base-100 border border-base-content/10 shadow-sm">
            <div class="card-body p-3.5 gap-1.5">
              <div class="flex items-center justify-between text-xs">
                <span class="font-semibold opacity-70 uppercase tracking-wider">CPU Load</span>
                <span class="font-mono text-[11px] opacity-60" x-text="telemetry ? (telemetry.cpuCount + ' Kerne') : '–'" />
              </div>
              <div class="text-lg font-bold font-mono" x-text="telemetry ? telemetry.load1.toFixed(2) : '–'" />
              <div
                class="text-[11px] font-mono opacity-60"
                x-text="telemetry ? ('5m: ' + telemetry.load5.toFixed(2) + ' · 15m: ' + telemetry.load15.toFixed(2)) : ''"
              />
            </div>
          </div>

          <div class="card bg-base-100 border border-base-content/10 shadow-sm">
            <div class="card-body p-3.5 gap-1.5">
              <div class="flex items-center justify-between text-xs">
                <span class="font-semibold opacity-70 uppercase tracking-wider">RAM</span>
                <span class="font-mono text-xs font-bold" x-text="telemetry ? (telemetry.memPercent + '%') : '–'" />
              </div>
              <progress
                class="progress w-full h-2"
                x-bind:class="telemetry && telemetry.memPercent >= 90 ? 'progress-error' : (telemetry && telemetry.memPercent >= 75 ? 'progress-warning' : 'progress-primary')"
                x-bind:value="telemetry ? telemetry.memPercent : 0"
                max="100"
              />
              <div class="text-[11px] font-mono opacity-60" x-text="telemetry ? (telemetry.memUsedMb + ' / ' + telemetry.memTotalMb + ' MB') : ''" />
            </div>
          </div>

          <div class="card bg-base-100 border border-base-content/10 shadow-sm">
            <div class="card-body p-3.5 gap-1.5">
              <div class="flex items-center justify-between text-xs">
                <span class="font-semibold opacity-70 uppercase tracking-wider">Speicher</span>
                <span class="font-mono text-xs font-bold" x-text="telemetry ? (telemetry.diskPercent + '%') : '–'" />
              </div>
              <progress
                class="progress w-full h-2"
                x-bind:class="telemetry && telemetry.diskPercent >= 90 ? 'progress-error' : (telemetry && telemetry.diskPercent >= 80 ? 'progress-warning' : 'progress-secondary')"
                x-bind:value="telemetry ? telemetry.diskPercent : 0"
                max="100"
              />
              <div
                class="text-[11px] font-mono opacity-60 truncate"
                x-text="telemetry ? (telemetry.diskUsedGb + ' / ' + telemetry.diskTotalGb + ' GB (' + telemetry.diskMount + ')') : ''"
              />
            </div>
          </div>
        </section>

        {/* Sleipnir-Dienste (Status & Restart) */}
        <section class="card bg-base-100 border border-base-content/10 shadow-sm p-3.5 flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold uppercase tracking-wider opacity-75">Dienste</span>
              <span class="badge badge-xs badge-ghost font-mono" x-text="healthyServicesLabel" />
            </div>
            <span class="text-xs font-mono opacity-75" x-show="serviceFeedback" x-text="serviceFeedback" style="display: none;" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <template x-for="svc in services" x-bind:key="svc.id">
              <div class="flex items-center justify-between gap-2 bg-base-200/70 border border-base-content/10 rounded-lg px-3 py-2">
                <div class="min-w-0 flex flex-col gap-0.5">
                  <div class="flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full shrink-0" x-bind:class="serviceDotClass(svc)" />
                    <span class="text-xs font-semibold truncate" x-text="svc.label" />
                    <span class="text-[10px] font-mono opacity-50" x-text="':' + svc.port" />
                  </div>
                  <div class="flex items-center gap-1.5 text-[10px] font-mono">
                    <span class="badge badge-xs font-mono" x-bind:class="serviceBadgeClass(svc)" x-text="svc.activeState" />
                    <span class="opacity-55" x-show="svc.pid" x-text="'PID ' + svc.pid" />
                  </div>
                </div>
                <button
                  type="button"
                  class="btn btn-xs btn-ghost border border-base-content/15 shrink-0"
                  x-bind:disabled="restartingServiceId !== null"
                  x-on:click="restartService(svc)"
                  title="Dienst neu starten"
                >
                  <span
                    x-show="restartingServiceId === svc.id"
                    class="loading loading-spinner loading-xs"
                    style="display: none;"
                  />
                  <span x-show="restartingServiceId !== svc.id">↻ Restart</span>
                </button>
              </div>
            </template>
          </div>
        </section>

        {/* Filter-Leiste */}
        <section class="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" class="tabs tabs-boxed bg-base-200 p-1">
            <button
              type="button"
              role="tab"
              class="tab tab-sm gap-1.5"
              x-bind:class="statusFilter === 'open' ? 'tab-active' : ''"
              x-on:click="setStatusFilter('open')"
            >
              <span>Offen</span>
              <span class="badge badge-xs font-mono" x-bind:class="counts.open > 0 ? 'badge-warning' : 'badge-ghost'" x-text="counts.open" />
            </button>
            <button
              type="button"
              role="tab"
              class="tab tab-sm gap-1.5"
              x-bind:class="statusFilter === 'acknowledged' ? 'tab-active' : ''"
              x-on:click="setStatusFilter('acknowledged')"
            >
              <span>Bestätigt</span>
              <span class="badge badge-xs badge-ghost font-mono" x-text="counts.acknowledged" />
            </button>
            <button
              type="button"
              role="tab"
              class="tab tab-sm gap-1.5"
              x-bind:class="statusFilter === 'archived' ? 'tab-active' : ''"
              x-on:click="setStatusFilter('archived')"
            >
              <span>Archiv</span>
              <span class="badge badge-xs badge-ghost font-mono" x-text="counts.archived" />
            </button>
            <button
              type="button"
              role="tab"
              class="tab tab-sm"
              x-bind:class="statusFilter === 'all' ? 'tab-active' : ''"
              x-on:click="setStatusFilter('all')"
            >
              Alle
            </button>
          </div>

          <div class="flex items-center gap-2">
            <select class="select select-xs sm:select-sm select-bordered bg-base-100" x-model="severityFilter">
              <option value="all">Alle Schweregrade</option>
              <option value="critical">Critical</option>
              <option value="error">Error</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>

            <button
              x-show="statusFilter === 'archived' && counts.archived > 0"
              type="button"
              class="btn btn-xs sm:btn-sm btn-outline btn-error"
              x-on:click="clearArchived()"
              style="display: none;"
            >
              Archiv leeren
            </button>
          </div>
        </section>

        {/* Event-Liste */}
        <section class="flex flex-col gap-2.5 pb-6">
          <div x-show="filteredEvents.length === 0" class="card bg-base-100 border border-base-content/10" style="display: none;">
            <div class="card-body py-10 text-center text-sm opacity-65">
              Keine Meldungen in dieser Ansicht.
            </div>
          </div>

          <template x-for="ev in filteredEvents" x-bind:key="ev.id">
            <article class="card bg-base-100 border border-base-content/10 shadow-sm">
              <div class="card-body p-3.5 sm:p-4 gap-2">
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span class="badge badge-sm font-mono uppercase" x-bind:class="severityBadgeClass(ev.severity)" x-text="ev.severity" />
                    <span class="badge badge-sm badge-outline font-mono" x-text="ev.source" />
                    <span class="badge badge-sm badge-ghost font-mono" x-text="ev.category" />
                    <span x-show="ev.count > 1" class="badge badge-sm badge-neutral font-mono" x-text="'×' + ev.count" style="display: none;" />
                  </div>
                  <span class="text-[11px] font-mono opacity-60 shrink-0" x-text="formatTimestamp(ev.lastSeenAt)" />
                </div>

                <h3 class="font-semibold text-sm sm:text-base leading-snug" x-text="ev.title" />

                <p
                  x-show="ev.details"
                  class="text-xs sm:text-sm opacity-80 whitespace-pre-wrap break-words"
                  x-text="ev.details"
                  style="display: none;"
                />

                <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-base-content/10">
                  <div class="flex items-center gap-2 text-xs">
                    <a
                      x-show="ev.link"
                      x-bind:href="ev.link"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="link link-primary font-mono"
                      style="display: none;"
                    >
                      ↗ Öffnen
                    </a>
                    <a
                      x-show="ev.kanbanCardUrl"
                      x-bind:href="ev.kanbanCardUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="badge badge-xs badge-info badge-outline font-mono"
                      style="display: none;"
                    >
                      Kanban verknüpft
                    </a>
                  </div>

                  <div class="flex flex-wrap items-center gap-1.5 ml-auto">
                    <button
                      x-show="ev.status === 'open'"
                      type="button"
                      class="btn btn-xs btn-success btn-outline"
                      x-on:click="setEventStatus(ev.id, 'acknowledged')"
                    >
                      ✓ Bestätigen
                    </button>
                    <button
                      x-show="ev.status !== 'archived'"
                      type="button"
                      class="btn btn-xs btn-ghost border border-base-content/15"
                      x-on:click="setEventStatus(ev.id, 'archived')"
                    >
                      📦 Archiv
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-primary btn-outline"
                      x-on:click="openKanbanDialog(ev)"
                    >
                      📋 Kanban
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-ghost text-error"
                      x-on:click="deleteEvent(ev.id)"
                      title="Meldung löschen"
                    >
                      🗑
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </template>
        </section>

        {/* Modal: Kanban-Karte in Notemate erstellen */}
        <dialog id="event-kanban-dialog" class="modal">
          <div class="modal-box max-w-md space-y-3">
            <h3 class="font-bold text-base">📋 Kanban-Karte in Notemate erstellen</h3>

            <div x-show="kanbanError" class="alert alert-error text-xs py-2" style="display: none;">
              <span x-text="kanbanError" />
            </div>

            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold opacity-70">Board</span>
              <select class="select select-sm select-bordered w-full" x-model="kanbanBoardId" x-on:change="onBoardChange()">
                <template x-for="b in kanbanBoards" x-bind:key="b.id">
                  <option x-bind:value="b.id" x-text="b.title" />
                </template>
              </select>
            </label>

            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold opacity-70">Spalte</span>
              <select class="select select-sm select-bordered w-full" x-model="kanbanColumn">
                <template x-for="col in selectedBoardColumns" x-bind:key="col">
                  <option x-bind:value="col" x-text="col" />
                </template>
              </select>
            </label>

            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold opacity-70">Kartentitel</span>
              <input type="text" class="input input-sm input-bordered w-full" x-model="kanbanTitle" />
            </label>

            <div class="modal-action">
              <button type="button" class="btn btn-sm btn-ghost" x-on:click="closeKanbanDialog()">Abbrechen</button>
              <button
                type="button"
                class="btn btn-sm btn-primary"
                x-bind:disabled="kanbanBusy || !kanbanBoardId || !kanbanTitle.trim()"
                x-on:click="submitKanbanCard()"
              >
                <span x-show="kanbanBusy" class="loading loading-spinner loading-xs" style="display: none;" />
                <span>Karte anlegen</span>
              </button>
            </div>
          </div>
          <form method="dialog" class="modal-backdrop">
            <button type="button" x-on:click="closeKanbanDialog()">close</button>
          </form>
        </dialog>
      </div>
    </div>
  );
};
