/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Nachrichten-Thread im aktiven Chat für Nutzer, Spielleiter, Szenenzustand, Charaktere und Szenenbilder. */
export const ChatMessages = () => (
  <div
    id="skald-thread"
    x-bind:class="showNotesPanel ? 'hidden sm:block' : ''"
    class="flex-1 min-h-0 overflow-y-auto px-2.5 py-3 sm:p-4 md:p-6 space-y-4 sm:space-y-5 max-w-4xl w-full mx-auto"
    x-on:scroll="onThreadScroll"
    x-on:touchstart="onThreadTouchStart"
    x-on:touchmove="onThreadTouchMove"
    x-on:touchend="onThreadTouchEnd"
    x-on:touchcancel="onThreadTouchEnd"
  >
    <template x-for="msg in (activeSession ? activeSession.messages : [])" x-bind:key="msg.id">
      <div
        class="group"
        x-bind:data-msg-id="msg.id"
        x-bind:class="messageGroupClass(msg.id)"
        x-bind:style="freshMessageStyle(msg.id)"
      >
        {/* User */}
        <template x-if="msg.kind === 'user'">
          <div class="chat chat-end">
            <div x-show="msg.portraitFile" class="chat-image avatar" style="display: none;">
              <div class="w-7 h-7 sm:w-9 sm:h-9 rounded-xl overflow-hidden">
                <img x-bind:src="msg.portraitFile ? './api/assets/' + msg.portraitFile : ''" class="object-cover" />
              </div>
            </div>
            <div
              class="chat-header text-xs opacity-70 mb-1 flex items-center gap-1.5"
              x-bind:class="openMessageMenuId === msg.id ? 'relative z-30 opacity-100' : ''"
            >
              <span x-text="msg.speakerName" />
              <span
                class="inline-flex items-center gap-1 transition-opacity"
                x-bind:class="openMessageMenuId === msg.id || speakingMessageId === msg.id ? 'opacity-100' : 'opacity-75 sm:opacity-35 sm:group-hover:opacity-100 focus-within:opacity-100'"
              >
                <button
                  type="button"
                  class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                  x-bind:class="speakingMessageId === msg.id ? 'text-primary opacity-100' : ''"
                  x-bind:title="speakingMessageId === msg.id ? 'Vorlesen stoppen' : 'Nachricht vorlesen'"
                  x-on:click="toggleSpeakMessage(msg)"
                  x-text="speakingMessageId === msg.id ? '⏹' : '🔊'"
                />
                <div class="relative inline-block">
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                    title="Nachricht-Aktionen"
                    x-on:click="toggleMessageMenu(msg.id, $event)"
                  >
                    ⋯
                  </button>
                  <ul
                    x-show="openMessageMenuId === msg.id"
                    style="display: none;"
                    class="menu bg-base-200 border border-base-content/15 rounded-box z-50 w-48 p-1.5 shadow-xl text-xs absolute right-0 top-full mt-1"
                  >
                    <li>
                      <button type="button" class="py-2" x-on:click="startEditMessage(msg, $event)">✎ Bearbeiten</button>
                    </li>
                    <li>
                      <button type="button" class="py-2" x-on:click="deleteChatMessage(msg.id, false)">🗑 Löschen</button>
                    </li>
                    <li>
                      <button type="button" class="py-2 text-error" x-on:click="deleteChatMessage(msg.id, true)">
                        ✂ Ab hier abschneiden
                      </button>
                    </li>
                  </ul>
                </div>
              </span>
            </div>
            <template x-if="editingMessageId !== msg.id">
              <div
                class="chat-bubble chat-bubble-primary max-w-[90%] sm:max-w-[80%]"
                x-bind:class="chatFontSizeClass"
                x-html="formatChatText(msg.content)"
              />
            </template>
            <template x-if="editingMessageId === msg.id">
              <div class="w-full max-w-xl bg-base-200 border border-base-content/15 rounded-xl p-2.5 flex flex-col gap-2">
                <textarea
                  rows={3}
                  class="textarea textarea-bordered w-full text-base sm:text-sm leading-snug"
                  x-model="editingMessageContent"
                />
                <div class="flex justify-end gap-1.5">
                  <button type="button" class="btn btn-xs btn-ghost" x-on:click="cancelEditMessage">Abbrechen</button>
                  <button type="button" class="btn btn-xs btn-primary" x-on:click="saveEditedMessage">Speichern</button>
                </div>
              </div>
            </template>
          </div>
        </template>

        {/* Narrator / Game Master */}
        <template x-if="msg.kind === 'narrator' && !isSceneStateMessage(msg)">
          <div
            class="my-2 px-3 sm:px-4 py-2.5 rounded-xl bg-base-200/80 border border-base-content/10 italic text-base-content/85"
            x-bind:class="chatFontSizeClass"
          >
            <div
              class="flex items-center justify-between gap-2 mb-1 not-italic"
              x-bind:class="openMessageMenuId === msg.id ? 'relative z-30' : ''"
            >
              <span class="font-semibold text-primary text-xs sm:text-sm" x-text="msg.speakerName + ':'" />
              <span
                class="inline-flex items-center gap-1 transition-opacity"
                x-bind:class="openMessageMenuId === msg.id || speakingMessageId === msg.id ? 'opacity-100' : 'opacity-75 sm:opacity-35 sm:group-hover:opacity-100 focus-within:opacity-100'"
              >
                <button
                  type="button"
                  class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                  x-bind:class="speakingMessageId === msg.id ? 'text-primary opacity-100' : ''"
                  x-bind:title="speakingMessageId === msg.id ? 'Vorlesen stoppen' : 'Nachricht vorlesen'"
                  x-on:click="toggleSpeakMessage(msg)"
                  x-text="speakingMessageId === msg.id ? '⏹' : '🔊'"
                />
                <div class="relative inline-block">
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                    title="Nachricht-Aktionen"
                    x-on:click="toggleMessageMenu(msg.id, $event)"
                  >
                    ⋯
                  </button>
                  <ul
                    x-show="openMessageMenuId === msg.id"
                    style="display: none;"
                    class="menu bg-base-200 border border-base-content/15 rounded-box z-50 w-48 p-1.5 shadow-xl text-xs absolute right-0 top-full mt-1"
                  >
                    <li>
                      <button type="button" class="py-2" x-on:click="startEditMessage(msg, $event)">✎ Bearbeiten</button>
                    </li>
                    <li>
                      <button type="button" class="py-2" x-on:click="deleteChatMessage(msg.id, false)">🗑 Löschen</button>
                    </li>
                    <li>
                      <button type="button" class="py-2 text-error" x-on:click="deleteChatMessage(msg.id, true)">
                        ✂ Ab hier abschneiden
                      </button>
                    </li>
                  </ul>
                </div>
              </span>
            </div>
            <template x-if="editingMessageId !== msg.id">
              <div x-html="formatChatText(msg.content)" />
            </template>
            <template x-if="editingMessageId === msg.id">
              <div class="not-italic flex flex-col gap-2 mt-1">
                <textarea
                  rows={3}
                  class="textarea textarea-bordered w-full text-base sm:text-sm leading-snug"
                  x-model="editingMessageContent"
                />
                <div class="flex justify-end gap-1.5">
                  <button type="button" class="btn btn-xs btn-ghost" x-on:click="cancelEditMessage">Abbrechen</button>
                  <button type="button" class="btn btn-xs btn-primary" x-on:click="saveEditedMessage">Speichern</button>
                </div>
              </div>
            </template>
          </div>
        </template>

        {/* Scene State (collapsible, excluded from TTS) */}
        <template x-if="isSceneStateMessage(msg)">
          <div class="relative my-1.5 rounded-lg bg-base-200/50 border border-base-content/10 text-base-content/75">
            <div class="absolute right-2 top-1 z-10 inline-flex items-center gap-0.5 opacity-80 sm:opacity-40 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                title="Bearbeiten"
                x-on:click="startEditMessage(msg, $event)"
              >
                ✎
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                title="Nur diese Nachricht löschen"
                x-on:click="deleteChatMessage(msg.id, false)"
              >
                🗑
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                title="Diese und alle folgenden Nachrichten entfernen"
                x-on:click="deleteChatMessage(msg.id, true)"
              >
                ✂
              </button>
            </div>
            <details>
              <summary class="px-3 py-2 pr-28 cursor-pointer select-none flex items-center gap-2 text-xs hover:text-base-content">
                <span class="font-medium opacity-80">🎬 Szenenzustand</span>
              </summary>
              <div class="px-3 pb-2.5 pt-1.5 border-t border-base-content/10 italic text-base-content/85" x-bind:class="chatFontSizeClass">
                <template x-if="editingMessageId !== msg.id">
                  <div x-html="formatChatText(msg.content)" />
                </template>
                <template x-if="editingMessageId === msg.id">
                  <div class="not-italic flex flex-col gap-2 mt-1">
                    <textarea
                      rows={3}
                      class="textarea textarea-bordered w-full text-base sm:text-sm leading-snug"
                      x-model="editingMessageContent"
                    />
                    <div class="flex justify-end gap-1.5">
                      <button type="button" class="btn btn-xs btn-ghost" x-on:click="cancelEditMessage">Abbrechen</button>
                      <button type="button" class="btn btn-xs btn-primary" x-on:click="saveEditedMessage">Speichern</button>
                    </div>
                  </div>
                </template>
              </div>
            </details>
          </div>
        </template>

        {/* Character */}
        <template x-if="msg.kind === 'character'">
          <div class="chat chat-start">
            <div x-show="msg.portraitFile" class="chat-image avatar" style="display: none;">
              <div class="w-7 h-7 sm:w-9 sm:h-9 rounded-xl overflow-hidden">
                <img x-bind:src="msg.portraitFile ? './api/assets/' + msg.portraitFile : ''" class="object-cover" />
              </div>
            </div>
            <div
              class="chat-header text-xs opacity-70 mb-1 flex items-center gap-1.5"
              x-bind:class="openMessageMenuId === msg.id ? 'relative z-30 opacity-100' : ''"
            >
              <span x-text="msg.speakerName" />
              <span
                class="inline-flex items-center gap-1 transition-opacity"
                x-bind:class="openMessageMenuId === msg.id || speakingMessageId === msg.id ? 'opacity-100' : 'opacity-75 sm:opacity-35 sm:group-hover:opacity-100 focus-within:opacity-100'"
              >
                <button
                  type="button"
                  class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                  x-bind:class="speakingMessageId === msg.id ? 'text-primary opacity-100' : ''"
                  x-bind:title="speakingMessageId === msg.id ? 'Vorlesen stoppen' : 'Nachricht vorlesen'"
                  x-on:click="toggleSpeakMessage(msg)"
                  x-text="speakingMessageId === msg.id ? '⏹' : '🔊'"
                />
                <div class="relative inline-block">
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                    title="Nachricht-Aktionen"
                    x-on:click="toggleMessageMenu(msg.id, $event)"
                  >
                    ⋯
                  </button>
                  <ul
                    x-show="openMessageMenuId === msg.id"
                    style="display: none;"
                    class="menu bg-base-200 border border-base-content/15 rounded-box z-50 w-48 p-1.5 shadow-xl text-xs absolute left-0 top-full mt-1"
                  >
                    <li>
                      <button type="button" class="py-2" x-on:click="startEditMessage(msg, $event)">✎ Bearbeiten</button>
                    </li>
                    <li>
                      <button type="button" class="py-2" x-on:click="deleteChatMessage(msg.id, false)">🗑 Löschen</button>
                    </li>
                    <li>
                      <button type="button" class="py-2 text-error" x-on:click="deleteChatMessage(msg.id, true)">
                        ✂ Ab hier abschneiden
                      </button>
                    </li>
                  </ul>
                </div>
              </span>
            </div>
            <template x-if="editingMessageId !== msg.id">
              <div
                class="chat-bubble max-w-[90%] sm:max-w-[80%]"
                x-bind:class="chatFontSizeClass"
                x-html="formatChatText(msg.content)"
              />
            </template>
            <template x-if="editingMessageId === msg.id">
              <div class="w-full max-w-xl bg-base-200 border border-base-content/15 rounded-xl p-2.5 flex flex-col gap-2">
                <textarea
                  rows={3}
                  class="textarea textarea-bordered w-full text-base sm:text-sm leading-snug"
                  x-model="editingMessageContent"
                />
                <div class="flex justify-end gap-1.5">
                  <button type="button" class="btn btn-xs btn-ghost" x-on:click="cancelEditMessage">Abbrechen</button>
                  <button type="button" class="btn btn-xs btn-primary" x-on:click="saveEditedMessage">Speichern</button>
                </div>
              </div>
            </template>
          </div>
        </template>

        {/* Scene Image */}
        <template x-if="msg.kind === 'image'">
          <div class="chat chat-start">
            <div class="chat-header text-xs opacity-70 mb-1 flex items-center gap-2">
              <span>Szenenbild</span>
              <span class="inline-flex items-center gap-0.5 opacity-80 sm:opacity-40 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button
                  type="button"
                  class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                  title="Bild-Nachricht löschen"
                  x-on:click="deleteChatMessage(msg.id, false)"
                >
                  🗑
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs h-7 min-h-7 px-2 text-sm"
                  title="Diese und alle folgenden Nachrichten entfernen"
                  x-on:click="deleteChatMessage(msg.id, true)"
                >
                  ✂
                </button>
              </span>
            </div>
            <div class="chat-bubble p-3 max-w-lg space-y-2">
              <img
                x-bind:src="msg.imageFile ? ('./api/assets/' + msg.imageFile) : ''"
                class="rounded-lg w-full h-auto object-cover"
              />
              <p class="text-[11px] opacity-60 font-mono" x-text="msg.imagePrompt" />
            </div>
          </div>
        </template>
      </div>
    </template>

    <div x-show="turnLoading" class="flex items-center gap-2 text-xs opacity-60 py-2" style="display: none;">
      <span class="loading loading-dots loading-sm" />
      <span>Spielleiter &amp; Charaktere reagieren...</span>
    </div>
  </div>
);
