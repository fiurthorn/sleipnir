/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ModelSelect } from "@sleipnir/core";

/** Rechter Werkstatt-Drawer mit Desktop-Resizer und neutralem Werkstatt-Chat. */
export const SkaldWorkshopDrawer = () => (
  <>
    <div
      x-show="showWorkshop"
      x-on:mousedown="startWorkshopResize($event)"
      x-on:dblclick="resetWorkshopWidth"
      x-bind:class="workshopResizing ? 'bg-primary' : 'bg-base-content/10 hover:bg-primary/60'"
      class="hidden md:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center transition-colors select-none z-30"
      title="Ziehen zum Verbreitern (Doppelklick = Standardbreite)"
      style="display: none;"
    >
      <div class="w-0.5 h-8 rounded-full bg-base-content/30 pointer-events-none" />
    </div>

    {/* RIGHT DRAWER: NEUTRALER WERKSTATT-CHAT */}
    <aside
      x-show="showWorkshop"
      x-bind:style="workshopAsideStyle"
      class="fixed inset-0 md:static w-full md:w-[var(--workshop-width,24rem)] md:shrink-0 bg-base-200 border-l border-base-content/10 flex flex-col z-50 md:z-30"
      style="display: none;"
    >
      <div class="px-4 py-3 border-b border-base-content/10 flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-bold text-sm">🧠 Werkstatt-Chat</h3>
            <p class="text-[11px] opacity-60">Neutraler Assistent für Charaktere, Orte &amp; Ideen</p>
          </div>
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="btn btn-ghost btn-xs"
              x-bind:class="showWorkshopPrompt ? 'btn-active' : ''"
              x-on:click="toggleWorkshopPrompt"
              title="Eigenen Tonalitäts-/System-Prompt bearbeiten"
            >
              ⚙ Prompt
            </button>
            <button type="button" class="btn btn-ghost btn-xs" x-on:click="clearWorkshop" title="Chat leeren">🗑</button>
            <button type="button" class="btn btn-ghost btn-xs" x-on:click="toggleWorkshop">✕</button>
          </div>
        </div>
        <ModelSelect
          groupsExpr="textModelGroups"
          xModel="workshopModelId"
          class="select select-xs select-bordered font-mono w-full bg-base-100"
          ariaLabel="Werkstatt-Modell"
        />
        <div x-show="showWorkshopPrompt" class="bg-base-100 border border-base-content/10 rounded-lg p-2 space-y-1.5" style="display: none;">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold opacity-80">Eigener Werkstatt-System-Prompt</span>
            <button type="button" class="btn btn-ghost btn-xs text-[10px]" x-on:click="resetWorkshopPrompt" title="Auf Standard zurücksetzen">
              ↺ Standard
            </button>
          </div>
          <textarea
            class="textarea textarea-bordered textarea-xs w-full text-xs leading-snug font-mono"
            rows={5}
            x-model="workshopSystemPrompt"
            x-on:input="saveWorkshopPrompt"
            placeholder="Tonalitäts- und Stilvorgaben für die Werkstatt..."
          />
        </div>
      </div>

      <div id="skald-workshop-thread" class="flex-1 overflow-y-auto p-3 space-y-3">
        <div x-show="workshopMessages.length === 0" class="text-xs opacity-60 text-center py-8 px-2">
          Entwirf hier gemeinsam mit der KI neue Charaktere, Charakterzüge, Orte oder Szenen-Ideen – links bleibt alles offen.
        </div>
        <template x-for="(wm, widx) in workshopMessages" x-bind:key="widx">
          <div class="chat" x-bind:class="wm.role === 'user' ? 'chat-end' : 'chat-start'">
            <div class="chat-header text-[11px] opacity-60 mb-0.5" x-text="wm.role === 'user' ? 'Du' : 'Werkstatt'" />
            <div
              class="chat-bubble text-xs sm:text-sm leading-relaxed"
              x-bind:class="wm.role === 'user' ? 'chat-bubble-primary' : ''"
            >
              <img
                x-show="wm.image"
                x-bind:src="wm.image"
                alt="Angehängtes Bild"
                class="max-h-48 rounded-lg mb-2 border border-base-content/15"
                style="display: none;"
              />
              <div x-html="formatChatText(wm.content)" />
            </div>
            <div
              x-show="wm.toolsUsed && wm.toolsUsed.length > 0"
              class="chat-footer flex flex-wrap gap-1 mt-1"
              style="display: none;"
            >
              <template x-for="toolName in (wm.toolsUsed || [])" x-bind:key="toolName">
                <span class="badge badge-xs badge-outline font-mono opacity-75" x-text="toolName" />
              </template>
            </div>
          </div>
        </template>
        <div x-show="workshopLoading" class="flex items-center gap-2 text-xs opacity-60" style="display: none;">
          <span class="loading loading-dots loading-xs" />
          <span>Schreibt...</span>
        </div>
      </div>

      <div class="p-3 border-t border-base-content/10 flex flex-col gap-2">
        <div
          x-show="workshopAttachedImage"
          class="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-base-100 border border-base-content/10 self-start"
          style="display: none;"
        >
          <img x-bind:src="workshopAttachedImage" alt="Vorschau" class="h-12 w-12 object-cover rounded" />
          <span class="text-xs opacity-75">Bild angehängt</span>
          <button
            type="button"
            class="btn btn-ghost btn-xs"
            x-on:click="clearWorkshopAttachedImage"
            title="Bild entfernen"
          >
            ✕
          </button>
        </div>

        <form x-on:submit="sendWorkshop" class="flex items-end gap-2">
          <label class="btn btn-ghost btn-sm px-2" title="Bild anhängen (oder per Strg+V / Drag & Drop)">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
              x-on:change="handleWorkshopFileSelect($event)"
            />
          </label>
          <textarea
            id="skald-workshop-input"
            rows={2}
            class="textarea textarea-bordered flex-1 text-base sm:text-sm leading-snug min-h-[3.25rem] max-h-40 resize-none py-2 px-3"
            placeholder="Idee, Charakterzug, Ort oder Bild (Strg+V)..."
            x-model="workshopInput"
            x-on:input="autoResizeWorkshopInput"
            x-on:keydown="handleWorkshopKeydown"
            x-on:paste="handleWorkshopPaste($event)"
            x-on:drop="handleWorkshopDrop($event)"
            x-on:dragover="onWorkshopDragOver($event)"
            x-bind:disabled="workshopLoading"
          />
          <button
            type="submit"
            class="btn btn-primary btn-sm self-end"
            x-bind:disabled="workshopLoading || (!workshopInput.trim() && !workshopAttachedImage)"
          >
            Senden
          </button>
        </form>
      </div>
    </aside>
  </>
);
