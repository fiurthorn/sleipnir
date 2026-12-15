/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ModelSelect } from "@sleipnir/core";

export const MailView = () => {
  return (
    <div
      x-show="appMode === 'mail'"
      class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-base-100"
      style="display: none;"
    >
      {/* Left Pane: Mailbox Switch, Search & Message List */}
      <aside
        x-bind:class="getMailAsideClass()"
        class="w-full lg:w-80 xl:w-96 shrink-0 lg:border-r border-base-content/10 bg-base-200/40 flex-col overflow-hidden"
      >
        <div class="p-3 border-b border-base-content/10 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="join border border-base-content/20 rounded-lg p-0.5 bg-base-200">
              <button
                type="button"
                class="join-item btn btn-sm sm:btn-xs px-3 sm:px-2.5"
                x-bind:class="mailAccount === 'ionos' ? 'btn-primary font-medium' : 'btn-ghost'"
                x-on:click="switchMailAccount('ionos')"
              >
                IONOS
              </button>
              <button
                type="button"
                class="join-item btn btn-sm sm:btn-xs px-3 sm:px-2.5"
                x-bind:class="mailAccount === 'gmail' ? 'btn-primary font-medium' : 'btn-ghost'"
                x-on:click="switchMailAccount('gmail')"
              >
                Gmail
              </button>
            </div>
            <button
              type="button"
              class="btn btn-sm sm:btn-xs btn-primary"
              x-on:click="startNewMail"
            >
              + Neue Mail
            </button>
          </div>

          <div x-show="mailAccount === 'gmail'" class="space-y-1.5" style="display: none;">
            <div class="flex items-center justify-between gap-2">
              <button
                type="button"
                x-show="!mailGmailToken"
                class="btn btn-xs btn-outline flex-1"
                x-bind:disabled="!mailGoogleClientId || mailGoogleLoading"
                x-on:click="connectGmail"
              >
                <span x-show="mailGoogleLoading" class="loading loading-spinner loading-xs" style="display: none;" />
                <span x-text="mailGoogleClientId ? 'Mit Google anmelden' : 'GOOGLE_CLIENT_ID fehlt'" />
              </button>
              <div x-show="mailGmailToken" class="flex items-center justify-between gap-2 w-full" style="display: none;">
                <span class="badge badge-xs badge-success badge-outline">Google verbunden</span>
                <button
                  type="button"
                  class="btn btn-xs btn-ghost text-xs opacity-70 hover:opacity-100"
                  x-on:click="disconnectGmail"
                >
                  Trennen
                </button>
              </div>
            </div>
          </div>

          <form
            x-on:submit="onMailSearchSubmit($event)"
            class="flex items-center gap-1.5"
          >
            <input
              type="text"
              x-model="mailQuery"
              placeholder="Postfach durchsuchen (leer = neueste)…"
              class="input input-sm sm:input-xs input-bordered flex-1 text-base sm:text-xs"
            />
            <button
              type="submit"
              class="btn btn-sm sm:btn-xs btn-outline shrink-0"
              x-bind:disabled="mailSearchLoading"
            >
              <span x-show="mailSearchLoading" class="loading loading-spinner loading-xs" style="display: none;" />
              <span x-show="!mailSearchLoading">Suchen</span>
            </button>
          </form>
        </div>

        {/* Message List */}
        <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-base-content/10">
          <template x-for="m in mailMessages" x-bind:key="m.account + '-' + m.id">
            <button
              type="button"
              class="w-full text-left px-3 py-2.5 hover:bg-base-200 transition flex flex-col gap-0.5"
              x-bind:class="mailSelected && mailSelected.id === m.id ? 'bg-primary/10 border-l-2 border-primary' : ''"
              x-on:click="openMail(m.id)"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold truncate" x-text="m.from || '(Unbekannt)'" />
                <span
                  x-show="m.unread"
                  class="badge badge-primary badge-xs shrink-0"
                >
                  Neu
                </span>
              </div>
              <div class="text-xs font-medium truncate text-base-content" x-text="m.subject" />
              <div class="text-[11px] opacity-60 truncate" x-text="m.snippet || m.date" />
            </button>
          </template>
          <p x-show="mailMessages.length === 0 && !mailSearchLoading" class="p-4 text-xs opacity-60">
            Klicke auf „Suchen“, um Mails aus <span class="font-semibold" x-text="getMailAccountLabel()" /> zu laden.
          </p>
        </div>
      </aside>

      {/* Right Pane: Mail Reader OR Composer with Live Paper Preview */}
      <section
        x-bind:class="getMailSectionClass()"
        class="flex-1 min-w-0 min-h-0 flex-col overflow-hidden"
      >
        {/* Selected Mail Reader */}
        <div
          x-show="showMailReader()"
          class="flex-1 min-h-0 flex flex-col overflow-hidden"
          style="display: none;"
        >
          <div class="p-2.5 sm:p-4 border-b border-base-content/10 bg-base-200/30 flex flex-col gap-2">
            <div class="flex items-start gap-2 min-w-0">
              <button
                type="button"
                class="btn btn-sm btn-ghost px-2 lg:hidden shrink-0"
                x-on:click="openMailMobileList"
                title="Zurück zum Postfach"
              >
                ←
              </button>
              <div class="min-w-0 flex-1">
                <h2 class="text-sm sm:text-base font-bold truncate" x-text="mailSelected ? mailSelected.subject : ''" />
                <p class="text-xs opacity-70 truncate">
                  Von: <span class="font-mono" x-text="mailSelected ? mailSelected.from : ''" />
                </p>
                <p class="text-[11px] opacity-60 truncate" x-text="mailSelected ? mailSelected.date : ''" />
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <div
                x-show="getMailHasHtml()"
                class="join border border-base-content/15 mr-1"
                style="display: none;"
              >
                <button
                  type="button"
                  class="join-item btn btn-xs px-2"
                  x-bind:class="getMailHtmlTabClass()"
                  x-on:click="showMailReadHtml"
                >
                  HTML
                </button>
                <button
                  type="button"
                  class="join-item btn btn-xs px-2"
                  x-bind:class="getMailTextTabClass()"
                  x-on:click="showMailReadText"
                >
                  Text
                </button>
              </div>
              <button
                type="button"
                class="btn btn-xs btn-ghost"
                x-bind:disabled="mailActionLoading"
                x-on:click="runMailMarkRead"
                title="Als gelesen markieren"
              >
                Gelesen
              </button>
              <button
                type="button"
                x-show="isMailGmail()"
                class="btn btn-xs btn-ghost"
                x-bind:disabled="mailActionLoading"
                x-on:click="runMailArchive"
                title="Aus Posteingang archivieren"
                style="display: none;"
              >
                Archivieren
              </button>
              <button
                type="button"
                class="btn btn-xs btn-outline"
                x-bind:disabled="mailActionLoading"
                x-on:click="runMailScanmateQueue"
                title="Anhänge in die ScanMate-Queue senden"
                x-text="getMailQueueLabel()"
              />
              <button
                type="button"
                class="btn btn-xs btn-error btn-outline"
                x-bind:disabled="mailActionLoading"
                x-on:click="runMailDelete"
                title="E-Mail löschen"
              >
                Löschen
              </button>
              <button
                type="button"
                class="btn btn-xs btn-primary"
                x-on:click="replyToSelectedMail"
              >
                ↩️ Antworten
              </button>
              <button
                type="button"
                class="btn btn-xs btn-outline"
                x-on:click="startNewMail"
              >
                ✉️ Verfassen
              </button>
            </div>
          </div>

          <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 sm:p-6 bg-[#e5e9f0]">
            <div class="max-w-[960px] bg-[#ffffff] text-[#1e242b] p-4 sm:p-8 border border-[#d8dee9] border-b-2 border-b-[#c4ccd8]">
              <div x-show="isMailReadHtml()" style="display: none;">
                <iframe
                  id="mail-reader-html-frame"
                  sandbox="allow-popups allow-popups-to-escape-sandbox"
                  title="E-Mail HTML-Ansicht"
                  class="w-full h-[65dvh] lg:h-[70vh] border-0 bg-[#ffffff]"
                  style="color-scheme: light;"
                />
              </div>
              <div
                x-show="isMailReadText()"
                class="whitespace-pre-wrap text-sm leading-relaxed font-sans"
                x-text="getMailTextBody()"
              />
            </div>
          </div>
        </div>

        {/* Composer + Live Paper Preview */}
        <div
          x-show="showMailComposerPane()"
          class="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {/* Compose Header Fields */}
          <div class="p-2 sm:p-3 border-b border-base-content/10 bg-base-200/20 space-y-2 shrink-0">
            {/* Mobile Compact Bar: Back + Header-Summary-Toggle + Send */}
            <div class="flex items-center justify-between gap-1.5 lg:hidden">
              <button
                type="button"
                class="btn btn-sm btn-ghost px-2 shrink-0"
                x-on:click="openMailMobileList"
                title="Zurück zum Postfach"
              >
                ←
              </button>
              <button
                type="button"
                class="btn btn-sm btn-ghost flex-1 min-w-0 justify-between px-2 font-normal border border-base-content/15"
                x-on:click="toggleMailHeadersExpanded"
              >
                <span class="truncate text-xs" x-text="getMailHeaderSummary()" />
                <span class="text-[10px] opacity-60 shrink-0" x-text="mailHeadersExpanded ? '▴' : '▾'" />
              </button>
              <button
                type="button"
                class="btn btn-sm btn-primary shrink-0"
                x-bind:disabled="mailSending"
                x-on:click="sendMail"
              >
                <span x-show="mailSending" class="loading loading-spinner loading-xs" style="display: none;" />
                <span x-show="!mailSending">Senden 🚀</span>
              </button>
            </div>

            <div
              x-show="mailReplyToId"
              class="flex items-center justify-between gap-2 px-2.5 py-1 rounded bg-primary/10 text-xs"
              style="display: none;"
            >
              <span class="truncate">
                ↩️ Antwort auf: <strong x-text="mailReplyToSubject" />
              </span>
              <button type="button" class="btn btn-ghost btn-xs" x-on:click="cancelMailReply">
                ✕
              </button>
            </div>

            <div x-show="showMailHeaderFields()" class="space-y-2">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  x-model="mailTo"
                  placeholder="An: empfaenger@example.com"
                  class="input input-sm sm:input-xs input-bordered w-full text-base sm:text-xs"
                />
                <input
                  type="text"
                  x-model="mailCc"
                  placeholder="CC (optional, kommagetrennt)"
                  class="input input-sm sm:input-xs input-bordered w-full text-base sm:text-xs"
                />
              </div>

              <input
                type="text"
                x-model="mailSubject"
                placeholder="Betreff…"
                class="input input-sm sm:input-xs input-bordered w-full font-medium text-base sm:text-xs lg:hidden"
              />
            </div>

            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <input
                type="text"
                x-model="mailSubject"
                placeholder="Betreff…"
                class="hidden lg:block input input-xs input-bordered flex-1 min-w-44 font-medium text-xs"
              />

              <div class="join border border-base-content/20 rounded-lg p-0.5 bg-base-200 shrink-0">
                <button
                  type="button"
                  class="join-item btn btn-sm sm:btn-xs px-2.5 sm:px-2"
                  x-bind:class="mailViewMode === 'edit' && !mailChatOpen ? 'btn-primary' : 'btn-ghost'"
                  x-on:click="setMailViewMode('edit')"
                >
                  Edit
                </button>
                <button
                  type="button"
                  class="join-item btn btn-sm sm:btn-xs px-2 hidden lg:inline-flex"
                  x-bind:class="mailViewMode === 'split' ? 'btn-primary' : 'btn-ghost'"
                  x-on:click="setMailViewMode('split')"
                >
                  Split
                </button>
                <button
                  type="button"
                  class="join-item btn btn-sm sm:btn-xs px-2.5 sm:px-2"
                  x-bind:class="mailViewMode === 'preview' && !mailChatOpen ? 'btn-primary' : 'btn-ghost'"
                  x-on:click="setMailViewMode('preview')"
                >
                  Preview
                </button>
              </div>

              <button
                type="button"
                class="btn btn-sm sm:btn-xs shrink-0"
                x-bind:class="getMailChatToggleClass()"
                x-on:click="toggleMailChat"
                title="KI-Assistent im Editor ein-/ausblenden"
              >
                🤖 KI
              </button>

              <button
                type="button"
                class="btn btn-sm sm:btn-xs btn-outline shrink-0"
                x-bind:disabled="mailFormatting || !mailBody.trim()"
                x-on:click="formatMailDraft"
                title="Markdown mit Prettier formatieren"
              >
                ✨ <span class="hidden sm:inline">Formatieren</span>
              </button>

              <button
                type="button"
                class="hidden lg:inline-flex btn btn-xs btn-primary shrink-0"
                x-bind:disabled="mailSending"
                x-on:click="sendMail"
              >
                <span x-show="mailSending" class="loading loading-spinner loading-xs" style="display: none;" />
                <span x-show="!mailSending">Senden 🚀</span>
              </button>
            </div>
          </div>

          {/* Split Editor & Live Paper Preview */}
          <div class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Left Column: KI Chat + Resizable Splitter + Markdown Editor */}
            <div
              id="mail-editor-chat-col"
              x-show="showMailEditorPane() || showMailAiPane()"
              class="flex-1 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-base-content/10 overflow-hidden"
            >
              {/* KI Compose Chat (oben auf Desktop, Vollbild-Tab auf Mobile) */}
              <div
                x-show="showMailAiPane()"
                x-bind:style="getMailChatPaneStyle()"
                class="min-h-0 flex flex-col shrink-0 bg-base-200/30 overflow-hidden"
              >
                <div class="px-3 py-1.5 border-b border-base-content/10 bg-base-200/60 flex items-center justify-between gap-2 shrink-0">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-xs font-semibold shrink-0">🤖 Mail-KI</span>
                    <span class="text-[10px] opacity-60 hidden sm:inline truncate">Websuche · MCP · Live-Edit</span>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <ModelSelect
                      groupsExpr="mailChatModels"
                      xModel="mailChatModelId"
                      class="select select-xs select-bordered font-mono text-[11px] max-w-36 sm:max-w-56"
                      ariaLabel="KI-Modell wählen"
                    />
                    <button
                      type="button"
                      class="btn btn-xs btn-ghost px-1.5"
                      x-on:click="clearMailChat"
                      title="Chat leeren"
                    >
                      🗑
                    </button>
                  </div>
                </div>

                <div class="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2 text-xs">
                  <p x-show="mailChatMessages.length === 0" class="opacity-60 text-[11px]">
                    Frag die KI z. B. nach Web-Infos, deinen NoteMate-/ScanMate-/HomeMate-Daten oder lass den Mail-Text direkt umschreiben.
                  </p>
                  <template x-for="cm in mailChatMessages" x-bind:key="cm.id">
                    <div
                      class="chat py-0.5"
                      x-bind:class="isMailChatUser(cm.role) ? 'chat-end' : 'chat-start'"
                    >
                      <div
                        class="chat-bubble text-xs whitespace-pre-wrap break-words py-2 px-3 min-h-0"
                        x-bind:class="isMailChatUser(cm.role) ? 'chat-bubble-primary' : 'bg-base-100 border border-base-content/10 text-base-content'"
                        x-text="cm.content"
                      />
                      <div
                        x-show="hasMailChatTools(cm)"
                        class="chat-footer text-[10px] opacity-60 font-mono mt-0.5"
                        x-text="formatMailChatTools(cm)"
                      />
                    </div>
                  </template>
                  <div x-show="mailChatLoading" class="flex items-center gap-1.5 opacity-70 text-[11px]" style="display: none;">
                    <span class="loading loading-spinner loading-xs" />
                    <span>Recherchiert / schreibt…</span>
                  </div>
                </div>

                <form
                  x-on:submit="onMailChatSubmit($event)"
                  class="p-2 border-t border-base-content/10 bg-base-100/70 flex items-end gap-1.5 shrink-0"
                >
                  <textarea
                    rows={2}
                    x-model="mailChatInput"
                    x-on:keydown="onMailChatKeydown($event)"
                    placeholder="Anweisung an Mail-KI (Enter = senden, Shift+Enter = Umbruch)…"
                    class="textarea textarea-xs textarea-bordered flex-1 resize-y min-h-10 max-h-32 text-base sm:text-xs leading-snug"
                    x-bind:disabled="mailChatLoading"
                  />
                  <button
                    type="submit"
                    class="btn btn-sm sm:btn-xs btn-primary shrink-0"
                    x-bind:disabled="mailChatLoading"
                  >
                    Senden
                  </button>
                </form>
              </div>

              {/* Resizable Horizontal Splitter (Desktop only) */}
              <div
                x-show="showMailAiPane() && showMailEditorPane()"
                x-on:mousedown="startMailSplitDrag($event)"
                x-on:touchstart="startMailSplitDrag($event)"
                class="hidden lg:flex h-2 bg-base-200 hover:bg-primary/40 border-y border-base-content/15 cursor-row-resize shrink-0 items-center justify-center select-none transition-colors"
                title="Größe zwischen KI-Chat und Editor verschieben"
              >
                <span class="w-10 h-0.5 rounded-full bg-base-content/30" />
              </div>

              {/* CodeMirror Markdown Editor (unten) */}
              <div
                x-show="showMailEditorPane()"
                x-init="initMailEditor($el)"
                class="flex-1 min-h-[180px] overflow-hidden bg-base-100"
              />
            </div>

            {/* Live Paper Preview */}
            <div
              x-show="showMailPreviewPane()"
              class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 sm:p-6 bg-[#e5e9f0]"
            >
              <div
                id="mail-paper-preview"
                class="mail-paper-preview max-w-[960px] bg-[#ffffff] text-[#1e242b] p-4 sm:p-8 border border-[#d8dee9] border-b-2 border-b-[#c4ccd8]"
                x-html="mailRenderedHtml"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
