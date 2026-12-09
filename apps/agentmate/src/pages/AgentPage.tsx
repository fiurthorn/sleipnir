/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { LOGO_WORDMARK, LOGO_WORDMARK_LIGHT, MateSwitcher, ModelSelect, ThemeToggle } from "@sleipnir/core";

export const AgentPage = () => {
  return (
    <>
      <MateSwitcher current="agent" />
      <div x-data="agentmate" class="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6 flex-1">
        <header class="flex flex-wrap justify-between items-center gap-4 border-b border-base-content/15 pb-4">
          <div class="flex items-center gap-3">
            <img
              src={LOGO_WORDMARK}
              alt="fiurthorn"
              class="h-8 w-auto"
              x-show="$store.theme.mode === 'dark'"
              style="display: none;"
            />
            <img
              src={LOGO_WORDMARK_LIGHT}
              alt="fiurthorn"
              class="h-8 w-auto"
              x-show="$store.theme.mode !== 'dark'"
            />
            <span class="badge badge-primary badge-outline font-mono text-xs">Agentmate</span>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <template x-for="srv in mcpServers" x-bind:key="srv.id">
              <span
                class="badge badge-sm font-mono gap-1.5"
                x-bind:class="srv.connected ? 'badge-success badge-outline' : 'badge-error badge-outline'"
                x-text="srv.name + (srv.connected ? ' (' + srv.toolCount + ')' : ' (offline)')"
              />
            </template>

            <ModelSelect
              groupsExpr="modelGroups"
              xModel="selectedModel"
              class="select select-sm select-bordered bg-base-100 font-mono text-xs"
              ariaLabel="Modell auswählen"
            />

            <button
              type="button"
              class="btn btn-sm btn-ghost"
              x-on:click="refreshConfig"
              title="MCP-Status aktualisieren"
            >
              ↻
            </button>

            <ThemeToggle />
          </div>
        </header>

        <div role="tablist" class="join border border-base-content/15 rounded-lg p-0.5 bg-base-200 self-start">
          <button
            type="button"
            role="tab"
            class="join-item btn btn-xs sm:btn-sm gap-1.5"
            x-bind:class="tab === 'triage' ? 'btn-primary font-medium' : 'btn-ghost'"
            x-on:click="setTabTriage"
          >
            <span>Beleg-Triage (ScanMate)</span>
            <span
              x-show="pendingQueue && pendingQueue.available"
              class="badge badge-xs font-mono"
              x-bind:class="pendingQueue && pendingQueue.count > 0 ? 'badge-warning' : 'badge-ghost'"
              x-text="pendingQueue ? pendingQueue.count : 0"
              style="display: none;"
            />
          </button>
          <button
            type="button"
            role="tab"
            class="join-item btn btn-xs sm:btn-sm"
            x-bind:class="tab === 'chat' ? 'btn-primary font-medium' : 'btn-ghost'"
            x-on:click="setTabChat"
          >
            Assistent (MCP-Chat)
          </button>
        </div>

        {/* TAB 1: BELEG-TRIAGE (CRON + MANUELL) */}
        <section x-show="tab === 'triage'" class="flex flex-col gap-4">
          <div class="card bg-base-100 border border-base-content/10 shadow-sm">
            <div class="card-body flex-row flex-wrap items-center justify-between gap-4 py-4">
              <div class="flex flex-col gap-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="card-title text-base">Automatische Beleg-Triage</h2>
                  <span class="badge badge-ghost badge-sm font-mono" x-text="'Cron: ' + cronSchedule" />
                  <span
                    class="badge badge-sm font-mono"
                    x-bind:class="!pendingQueue || !pendingQueue.available ? 'badge-error badge-outline' : (pendingQueue.count > 0 ? 'badge-warning' : 'badge-success badge-outline')"
                    x-text="!pendingQueue || !pendingQueue.available ? 'Queue: offline' : ('Queue: ' + pendingQueue.count + (pendingQueue.count === 1 ? ' Dokument' : ' Dokumente'))"
                  />
                </div>
                <p class="text-xs text-base-content/70">
                  Läuft automatisch per Deno.cron und archiviert offene Scans nach ScanMate (Status „Zu prüfen“).
                </p>
              </div>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                x-bind:disabled="triageLoading"
                x-on:click="runTriageNow"
              >
                <span x-show="triageLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                <span>Triage jetzt ausführen</span>
              </button>
            </div>
          </div>

          <div class="card bg-base-100 border border-base-content/10 shadow-sm">
            <div class="card-body flex-row flex-wrap items-center justify-between gap-4 py-4">
              <div class="flex flex-col gap-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="card-title text-base">Gmail-Label importieren</h2>
                  <span
                    class="badge badge-sm font-mono"
                    x-bind:class="googleClientId ? 'badge-info badge-outline' : 'badge-ghost'"
                    x-text="googleClientId ? (gmailAccessToken ? 'Google: verbunden' : 'Google: bereit') : 'GOOGLE_CLIENT_ID fehlt'"
                  />
                </div>
                <p class="text-xs text-base-content/70">
                  Holt alle E-Mails mit dem angegebenen Gmail-Label, schiebt echte Anhänge (ohne Inline-Bilder) nach ScanMate und entfernt das Label
                  nach Erfolg.
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  class="input input-bordered input-sm w-40 font-mono text-xs"
                  placeholder="Label (z. B. ScanMate)"
                  x-model="gmailLabel"
                  x-bind:disabled="gmailLoading"
                />
                <button
                  type="button"
                  class="btn btn-secondary btn-sm"
                  x-bind:disabled="gmailLoading || !googleClientId"
                  x-on:click="importFromGmail"
                >
                  <span x-show="gmailLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                  <span>Aus Gmail holen &amp; archivieren</span>
                </button>
              </div>
            </div>
          </div>

          <div x-show="triageError" class="alert alert-error text-sm" style="display: none;">
            <span x-text="triageError" />
          </div>

          <div x-show="triageNotice" class="alert alert-info text-sm" style="display: none;">
            <span x-text="triageNotice" />
          </div>

          <div
            x-show="pendingQueue && pendingQueue.items && pendingQueue.items.length > 0"
            class="card bg-base-100 border border-base-content/10 shadow-sm"
            style="display: none;"
          >
            <div class="card-body gap-2.5 py-4">
              <div class="flex flex-wrap justify-between items-center gap-2 border-b border-base-content/10 pb-2">
                <span class="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                  In der Agent-Queue wartend
                </span>
                <span
                  class="badge badge-warning badge-sm font-mono"
                  x-text="pendingQueue.count + (pendingQueue.count === 1 ? ' Dokument' : ' Dokumente')"
                />
              </div>
              <div class="flex flex-col gap-1.5">
                <template x-for="qitem in (pendingQueue ? pendingQueue.items : [])" x-bind:key="qitem.id">
                  <div class="flex flex-wrap justify-between items-center gap-2 px-3 py-2 rounded-lg bg-base-200/60 border border-base-content/10 text-xs">
                    <span class="font-medium" x-text="qitem.label || qitem.id" />
                    <span class="font-mono text-base-content/60" x-text="qitem.pageCount + ' Seite(n) · ' + qitem.createdAt" />
                  </div>
                </template>
              </div>
            </div>
          </div>

          <div x-show="lastTriageRun" class="card bg-base-100 border border-base-content/10 shadow-sm" style="display: none;">
            <div class="card-body gap-3 py-4">
              <div class="flex flex-wrap justify-between items-center gap-2 border-b border-base-content/10 pb-2">
                <span class="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                  Letzter Lauf
                </span>
                <span
                  class="font-mono text-xs text-base-content/60"
                  x-text="lastTriageRun ? (lastTriageRun.ranAt + ' · ' + lastTriageRun.source + ' · ' + lastTriageRun.count + ' Beleg(e)') : ''"
                />
              </div>

              <div class="flex flex-col gap-2">
                <template x-for="item in (lastTriageRun ? lastTriageRun.items : [])" x-bind:key="item.pendingId">
                  <div class="flex flex-wrap justify-between items-center gap-2 p-2.5 rounded-lg bg-base-200/60 border border-base-content/10">
                    <div class="flex flex-col gap-0.5">
                      <span class="font-semibold text-sm" x-text="item.title" />
                      <span
                        class="font-mono text-xs text-base-content/60"
                        x-text="'📁 ' + item.targetPath + (item.sender ? ' · ' + item.sender : '')"
                      />
                      <span x-show="item.error" class="text-xs text-error" x-text="item.error" style="display: none;" />
                    </div>
                    <span
                      class="badge badge-sm"
                      x-bind:class="item.archived ? 'badge-success badge-outline' : 'badge-error badge-outline'"
                      x-text="item.archived ? 'Archiviert (Zu prüfen)' : 'Fehler'"
                    />
                  </div>
                </template>
              </div>
            </div>
          </div>
        </section>

        {/* TAB 2: ASSISTENT CHAT */}
        <section x-show="tab === 'chat'" class="flex flex-col gap-3 flex-1 min-h-0" style="display: none;">
          <div class="card bg-base-100 border border-base-content/10 shadow-sm flex-1 flex flex-col h-[calc(100dvh-13rem)] min-h-[420px]">
            <div class="px-4 py-2 border-b border-base-content/10 flex items-center justify-between gap-2">
              <span class="text-xs font-mono text-base-content/70">
                Globaler MCP-Assistent (ScanMate · NoteMate)
              </span>
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                x-show="chatMessages.length > 0"
                x-on:click="clearChat"
                title="Chat-Verlauf leeren"
                style="display: none;"
              >
                🗑️ Chat leeren
              </button>
            </div>

            <div id="agent-chat-thread" class="card-body flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto">
              <div
                x-show="chatMessages.length === 0 && !chatLoading"
                class="my-auto text-center py-8 flex flex-col items-center gap-4"
              >
                <p class="text-sm text-base-content/70 max-w-md">
                  Frag mich zu deinen Belegen in ScanMate oder deinen Notizen, Rezepten &amp; Kanban-Boards in NoteMate – oder hänge direkt ein Foto
                  an.
                </p>
                <div class="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    class="btn btn-xs btn-outline"
                    x-on:click="sendQuickPrompt('Welche offenen Scans warten gerade in ScanMate?')"
                  >
                    📷 Offene Scans prüfen
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs btn-outline"
                    x-on:click="sendQuickPrompt('Welche Kanban-Karten sind überfällig?')"
                  >
                    📋 Überfällige Kanban-Karten
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs btn-outline"
                    x-on:click="sendQuickPrompt('Welche Rezepte haben wir in NoteMate?')"
                  >
                    🍳 Rezepte in NoteMate
                  </button>
                </div>
              </div>

              <template x-for="(msg, idx) in chatMessages" x-bind:key="idx">
                <div class="chat" x-bind:class="msg.role === 'user' ? 'chat-end' : 'chat-start'">
                  <div class="chat-header text-xs opacity-60 mb-1 flex items-center gap-2">
                    <span x-text="msg.role === 'user' ? 'Du' : 'Agentmate'" />
                    <button
                      x-show="msg.role === 'assistant'"
                      type="button"
                      class="btn btn-ghost btn-xs px-1.5 h-5 min-h-0 text-[11px]"
                      x-on:click="copyMessage(idx)"
                      x-text="copiedIdx === idx ? '✓ Kopiert' : '📋 Kopieren'"
                    />
                  </div>
                  <div
                    class="chat-bubble text-sm"
                    x-bind:class="msg.role === 'user' ? 'chat-bubble-primary whitespace-pre-wrap' : 'prose prose-sm max-w-none'"
                  >
                    <img
                      x-show="msg.image"
                      x-bind:src="msg.image"
                      alt="Angehängtes Bild"
                      class="max-h-48 rounded-lg mb-2 border border-base-content/15"
                      style="display: none;"
                    />
                    <div x-show="msg.role === 'user' && msg.content" x-text="msg.content" />
                    <div
                      x-show="msg.role === 'assistant'"
                      class="markdown-body"
                      x-html="renderMarkdown(msg.content)"
                    />
                  </div>
                  <div
                    x-show="msg.toolsUsed && msg.toolsUsed.length > 0"
                    class="chat-footer text-[11px] opacity-60 mt-1 font-mono"
                    x-text="msg.toolsUsed ? 'Tools: ' + msg.toolsUsed.join(', ') : ''"
                    style="display: none;"
                  />
                </div>
              </template>

              <div x-show="chatLoading" class="chat chat-start" style="display: none;">
                <div class="chat-header text-xs opacity-60 mb-1">Agentmate</div>
                <div class="chat-bubble text-sm flex items-center gap-2">
                  <span class="loading loading-dots loading-sm" />
                  <span class="opacity-75">Agent arbeitet (MCP-Tools werden ggf. abgefragt)…</span>
                </div>
              </div>
            </div>

            <div class="p-3 border-t border-base-content/10 flex flex-col gap-2">
              <div
                x-show="attachedImage"
                class="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-base-200 border border-base-content/10 self-start"
                style="display: none;"
              >
                <img x-bind:src="attachedImage" alt="Vorschau" class="h-12 w-12 object-cover rounded" />
                <span class="text-xs opacity-75">Bild angehängt</span>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs"
                  x-on:click="clearAttachedImage"
                  title="Bild entfernen"
                >
                  ✕
                </button>
              </div>

              <form x-on:submit="sendChat" class="flex items-end gap-2">
                <label class="btn btn-ghost btn-sm px-2.5" title="Bild anhängen (z. B. Rezept-Foto)">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                  <input
                    type="file"
                    class="hidden"
                    accept="image/*"
                    x-on:change="handleFileSelect($event)"
                  />
                </label>
                <textarea
                  x-ref="chatInput"
                  x-model="chatInput"
                  x-on:keydown="onChatKeydown($event)"
                  x-on:input="autoResizeChatInput($event.target)"
                  x-on:paste="handlePaste($event)"
                  x-on:drop="handleDrop($event)"
                  x-on:dragover="onDragOver($event)"
                  rows={1}
                  class="textarea textarea-bordered flex-1 min-h-[52px] max-h-36 resize-none focus:outline-primary text-base sm:text-sm leading-snug"
                  placeholder="Nachricht an Agentmate (Bilder per Strg+V / Drag & Drop anhängen)..."
                  x-bind:disabled="chatLoading"
                />
                <button
                  type="submit"
                  class="btn btn-sm md:btn-md btn-primary px-4 sm:px-5 shadow-sm"
                  x-bind:disabled="chatLoading || (!chatInput.trim() && !attachedImage)"
                >
                  <span x-show="chatLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                  <span>Senden</span>
                </button>
              </form>

              <div class="hidden sm:block text-[11px] opacity-60 px-1">
                Enter = Senden (Mobile: Strg+Enter) · Shift+Enter = Umbruch · Bilder per Strg+V oder Drag &amp; Drop
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
};
