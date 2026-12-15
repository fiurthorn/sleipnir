/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MateSwitcher, ModelSelect, ThemeToggle } from "@sleipnir/core";

export const StudioPage = () => {
  return (
    <>
      <MateSwitcher current="schatten" />
      <div x-data="schattenbild" class="flex-1 flex flex-col min-h-0">
        {/* Top Studio Header */}
        <header
          data-headroom="mobile"
          class="navbar bg-base-200 border-b border-base-content/10 px-3 min-h-12 shrink-0 gap-2 flex-wrap"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="font-bold text-base tracking-tight">🎙 Schattenbild</span>
            <select
              class="select select-xs select-bordered max-w-60 font-medium"
              x-bind:value="activeEpisodeId"
              x-on:change="selectEpisode($event.target.value)"
            >
              <template x-for="ep in episodes" x-bind:key="ep.id">
                <option x-bind:value="ep.id" x-bind:selected="ep.id === activeEpisodeId" x-text="ep.titel + ' (' + ep.status + ')'" />
              </template>
            </select>
            <button type="button" class="btn btn-xs btn-outline" x-on:click="createNewEpisode" title="Neue Episode anlegen">
              ＋ Neu
            </button>
            <button
              type="button"
              class="btn btn-xs btn-primary"
              x-bind:disabled="saving"
              x-on:click="saveEpisode"
              title="Speichern (Strg+S)"
            >
              <span x-show="saving" class="loading loading-spinner loading-xs" style="display: none;" />
              <span x-text="dirty ? '💾 Speichern *' : '💾 Gespeichert'" />
            </button>
          </div>

          <div class="flex items-center gap-2 ml-auto flex-wrap">
            <span class="badge badge-sm badge-outline font-mono" x-text="wordCountLabel" />
            <span
              class="badge badge-sm"
              x-bind:class="ttsAvailable ? 'badge-success badge-outline' : 'badge-warning badge-outline'"
              x-text="ttsAvailable ? '✓ Supertonic V3' : '○ TTS offline'"
            />
            <button
              type="button"
              class="btn btn-xs btn-outline"
              x-on:click="sendSelectionToLektor"
              title="Markierten Text / Absatz direkt ins Lektorat schicken (Strg+L)"
            >
              ✒️ Lektorat
            </button>
            <button
              type="button"
              class="btn btn-xs btn-outline"
              x-bind:disabled="!ttsAvailable || previewLoading"
              x-on:click="previewSelection"
              title="Markierten Text / aktuelle Zeile vorhören (Strg+Alt+P)"
            >
              <span x-show="previewLoading" class="loading loading-spinner loading-xs" style="display: none;" />
              <span>🔊 Auswahl</span>
            </button>
            <button
              x-show="playingAudio"
              type="button"
              class="btn btn-xs btn-error btn-outline"
              x-on:click="stopAudio"
              style="display: none;"
            >
              ⏹ Stop
            </button>
            <ThemeToggle />
          </div>
        </header>

        {/* Error / Status Banner */}
        <div x-show="error" class="alert alert-error rounded-none py-1.5 px-3 text-xs shrink-0" style="display: none;">
          <span x-text="error" />
          <button type="button" class="btn btn-xs btn-ghost ml-auto" x-on:click="error = ''">✕</button>
        </div>

        {/* Main Split-Screen Workspace */}
        <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-base-content/10">
          {/* Left: Monospace Script & YAML Editor */}
          <section class="flex flex-col min-h-0 bg-base-100">
            <div class="px-3 py-1.5 bg-base-200/70 border-b border-base-content/10 flex items-center justify-between text-xs">
              <span class="font-semibold opacity-80">Skript &amp; YAML-Header (Monospace)</span>
              <span class="opacity-60 font-mono text-[11px]">
                Syntax: [Sprecher] · [0.4s] · {"{Original|Aussprache}"}
              </span>
            </div>
            <div class="flex-1 min-h-0 flex overflow-hidden bg-base-100">
              <pre
                id="sb-editor-gutter"
                aria-hidden="true"
                class="select-none text-right px-2.5 py-3 md:py-4 bg-base-200/50 text-base-content/40 border-r border-base-content/10 font-mono text-xs md:text-sm leading-relaxed overflow-hidden shrink-0 min-w-[3rem]"
                x-text="editorLineNumbers"
              />
              <textarea
                id="sb-editor"
                wrap="off"
                class="flex-1 w-full px-3 md:px-4 py-3 md:py-4 bg-base-100 font-mono text-xs md:text-sm leading-relaxed whitespace-pre overflow-x-auto resize-none focus:outline-none"
                spellcheck={false}
                x-model="rawMarkdown"
                x-on:input="onEditorInput"
                x-on:keydown="handleEditorKeydown"
                x-on:scroll="syncEditorScroll($event)"
              />
            </div>
          </section>

          {/* Right: Segments, Global Lexicon, Cast & Plot */}
          <section class="flex flex-col min-h-0 bg-base-200/40">
            <div class="px-3 py-1.5 bg-base-200 border-b border-base-content/10 flex items-center gap-1 shrink-0 overflow-x-auto">
              <div class="join border border-base-content/15 rounded-lg p-0.5 bg-base-100/60 shrink-0">
                <button
                  type="button"
                  class="join-item btn btn-xs"
                  x-bind:class="rightTab === 'segments' ? 'btn-primary font-medium' : 'btn-ghost'"
                  x-on:click="rightTab = 'segments'"
                >
                  🎙 Segmente (<span x-text="parsed.segments ? parsed.segments.length : 0" />)
                </button>
                <button
                  type="button"
                  class="join-item btn btn-xs"
                  x-bind:class="rightTab === 'lexicon' ? 'btn-primary font-medium' : 'btn-ghost'"
                  x-on:click="rightTab = 'lexicon'"
                >
                  📖 Lexikon (<span x-text="lexicon.length" />)
                </button>
                <button
                  type="button"
                  class="join-item btn btn-xs"
                  x-bind:class="rightTab === 'meta' ? 'btn-primary font-medium' : 'btn-ghost'"
                  x-on:click="rightTab = 'meta'"
                >
                  🎭 Figuren &amp; Plot
                </button>
                <button
                  type="button"
                  class="join-item btn btn-xs"
                  x-bind:class="rightTab === 'workshop' ? 'btn-primary font-medium' : 'btn-ghost'"
                  x-on:click="rightTab = 'workshop'"
                >
                  🧠 Werkstatt
                </button>
                <button
                  type="button"
                  class="join-item btn btn-xs"
                  x-bind:class="rightTab === 'lektor' ? 'btn-primary font-medium' : 'btn-ghost'"
                  x-on:click="rightTab = 'lektor'"
                >
                  ✒️ Lektorat
                </button>
              </div>
              <button
                type="button"
                class="btn btn-xs"
                x-bind:class="rightTab === 'render' ? 'btn-primary' : 'btn-ghost'"
                x-on:click="openRenderTab"
              >
                🎬 Render &amp; Medien
              </button>
            </div>

            {/* Tab 1: Parsed Segments + TTS vs Subtitle Comparison */}
            <div x-show="rightTab === 'segments'" class="flex-1 overflow-y-auto p-3 space-y-2">
              <template x-for="seg in (parsed.segments || [])" x-bind:key="seg.index">
                <div class="p-2.5 rounded-lg bg-base-100 border border-base-content/10 text-xs space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="badge badge-xs badge-primary font-semibold" x-text="seg.speaker" />
                      <span class="badge badge-xs badge-ghost font-mono" x-text="'Stimme: ' + voiceForSpeaker(seg.speaker)" />
                      <span class="badge badge-xs badge-outline font-mono" x-text="seg.pauseAfterMs + ' ms'" />
                      <span
                        x-show="seg.sceneTag"
                        class="badge badge-xs badge-ghost opacity-75"
                        x-text="'🎬 ' + seg.sceneTag"
                        style="display: none;"
                      />
                    </div>
                    <button
                      type="button"
                      class="btn btn-xs btn-outline"
                      x-bind:disabled="!ttsAvailable || previewLoading"
                      x-on:click="previewSegment(seg)"
                      title="Diesen Block vorhören"
                    >
                      ▶
                    </button>
                  </div>
                  <p class="text-base-content leading-relaxed" x-text="seg.subtitleText" />
                  <p
                    x-show="seg.ttsText !== seg.subtitleText"
                    class="text-[11px] font-mono text-warning bg-warning/10 px-2 py-1 rounded"
                    x-text="'TTS → ' + seg.ttsText"
                    style="display: none;"
                  />
                </div>
              </template>
            </div>

            {/* Tab 2: Global Pronunciation Lexicon */}
            <div x-show="rightTab === 'lexicon'" class="flex-1 overflow-y-auto p-3 space-y-3" style="display: none;">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-xs opacity-75">
                  Wird vor jeder Synthese automatisch angewendet – die Untertitel bleiben unberührt.
                </p>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <select class="select select-xs select-bordered font-mono" x-model="lexiconVoice" title="Stimme für Lexikon-Hörprobe">
                    <template x-for="v in voices" x-bind:key="'lex-v-' + v.id">
                      <option x-bind:value="v.id" x-text="v.id" />
                    </template>
                  </select>
                  <button type="button" class="btn btn-xs btn-outline" x-on:click="addLexiconRow">＋ Eintrag</button>
                  <button type="button" class="btn btn-xs btn-primary" x-on:click="saveLexiconList">💾 Lexikon speichern</button>
                </div>
              </div>
              <div class="space-y-2">
                <template x-for="(row, idx) in lexicon" x-bind:key="row.id || idx">
                  <div class="p-2 rounded-lg bg-base-100 border border-base-content/10 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs">
                    <input
                      type="text"
                      placeholder="Wort / Pattern"
                      class="input input-xs input-bordered sm:col-span-4 font-mono"
                      x-model="row.pattern"
                    />
                    <input
                      type="text"
                      placeholder="Aussprache (TTS)"
                      class="input input-xs input-bordered sm:col-span-4 font-mono"
                      x-model="row.replacement"
                    />
                    <label class="flex items-center gap-1 sm:col-span-2 cursor-pointer">
                      <input type="checkbox" class="checkbox checkbox-xs" x-model="row.caseSensitive" />
                      <span class="text-[11px]">Aa</span>
                    </label>
                    <div class="flex items-center justify-end gap-1 sm:col-span-2">
                      <button
                        type="button"
                        class="btn btn-xs btn-outline"
                        x-bind:disabled="!ttsAvailable || previewLoading || !(row.replacement || row.pattern)"
                        x-on:click="previewLexiconRow(row)"
                        title="Aussprache probehören"
                      >
                        ▶
                      </button>
                      <button
                        type="button"
                        class="btn btn-xs btn-error btn-outline"
                        x-on:click="removeLexiconRow(idx)"
                        title="Eintrag entfernen"
                      >
                        🗑
                      </button>
                    </div>
                  </div>
                </template>
              </div>
            </div>

            {/* Tab 3: Cast & 3-Act Plot Overview */}
            <div x-show="rightTab === 'meta'" class="flex-1 overflow-y-auto p-3 space-y-3 text-xs" style="display: none;">
              <div class="p-3 rounded-lg bg-base-100 border border-base-content/10 space-y-2">
                <h3 class="font-bold text-sm" x-text="meta.titel || 'Episode'" />
                <div class="flex flex-wrap gap-2 opacity-80">
                  <span class="badge badge-xs badge-outline" x-text="'Serie: ' + (meta.serie || '-')" />
                  <span class="badge badge-xs badge-outline" x-text="'Status: ' + (meta.status || 'entwurf')" />
                  <span class="badge badge-xs badge-outline" x-text="'Ziel: ' + (meta.ziel_dauer_min || 12) + ' min'" />
                </div>
              </div>

              <div class="p-3 rounded-lg bg-base-100 border border-base-content/10 space-y-2">
                <h4 class="font-semibold">Figuren &amp; Stimm-Mapping</h4>
                <div class="space-y-1.5">
                  <template x-for="fig in metaFiguresList" x-bind:key="fig.name">
                    <div class="flex items-center justify-between gap-2 p-1.5 rounded bg-base-200/60">
                      <div>
                        <span class="font-semibold" x-text="fig.name" />
                        <span class="opacity-65 ml-1" x-text="'(' + (fig.rolle || 'nebenfigur') + ')'" />
                        <p class="text-[11px] opacity-75" x-text="fig.ton" />
                      </div>
                      <span class="badge badge-xs badge-primary font-mono" x-text="fig.stimme + ' · ' + fig.tempo + 'x'" />
                    </div>
                  </template>
                </div>
              </div>

              <div class="p-3 rounded-lg bg-base-100 border border-base-content/10 space-y-2">
                <h4 class="font-semibold">3-Akt-Plot</h4>
                <template x-for="akt in metaPlotList" x-bind:key="akt.key">
                  <div class="p-2 rounded bg-base-200/50 space-y-0.5">
                    <div class="font-semibold uppercase text-[10px] opacity-70" x-text="akt.key + (akt.ort ? ' — ' + akt.ort : '')" />
                    <p x-text="akt.inhalt || '(leer)'" />
                  </div>
                </template>
              </div>
            </div>

            {/* Tab 4 & 5: Story Workshop & Lektorat */}
            <div
              x-show="rightTab === 'workshop' || rightTab === 'lektor'"
              class="flex-1 min-h-0 flex flex-col"
              style="display: none;"
            >
              <div class="px-3 py-2 bg-base-100 border-b border-base-content/10 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <span class="font-semibold" x-text="rightTab === 'lektor' ? '✒️ Lektorat &amp; Regie' : '🧠 Story- &amp; Plot-Werkstatt'" />
                <div class="flex items-center gap-1.5 flex-wrap">
                  <ModelSelect
                    groupsExpr="modelGroups"
                    xBindValue="activeAiModelId"
                    xOnChange="setAiModel($event.target.value)"
                    selectedExpr="m.id === activeAiModelId"
                    class="select select-xs select-bordered font-mono max-w-52"
                    ariaLabel="KI-Modell auswählen"
                  />
                  <button type="button" class="btn btn-xs btn-ghost" x-on:click="clearAiChat">Leeren</button>
                </div>
              </div>

              {/* Lektorat Context Box (from Strg+L) */}
              <div
                x-show="rightTab === 'lektor' && lektorSelection"
                class="mx-3 mt-2 p-2 rounded bg-warning/10 border border-warning/30 text-xs space-y-1 shrink-0"
                style="display: none;"
              >
                <div class="flex justify-between items-center">
                  <span class="font-semibold text-[11px] text-warning">📌 Markierte Passage (Strg+L)</span>
                  <button type="button" class="btn btn-xs btn-ghost" x-on:click="lektorSelection = ''">✕</button>
                </div>
                <pre class="whitespace-pre-wrap font-mono text-[11px] max-h-24 overflow-y-auto opacity-85" x-text="lektorSelection" />
              </div>

              {/* Quick Actions */}
              <div class="px-3 pt-2 flex flex-wrap gap-1.5 shrink-0">
                <template x-if="rightTab === 'lektor'">
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      class="btn btn-xs btn-outline"
                      x-on:click="sendAiQuick('Prüfe Grammatik, Flexion, Syntax und Sprechfluss. Liefere eine direkt übernehmbare Fassung.')"
                    >
                      Flexion &amp; Sprechfluss
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-outline"
                      x-on:click="sendAiQuick('Setze sinnvolle Regie-Pausen ([0.3s], [0.6s], [1.2s]) und {Original|Aussprache}-Hinweise für schwer sprechbare Wörter.')"
                    >
                      Pausen &amp; Regie
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-outline"
                      x-on:click="sendAiQuick('Straffe den Text, entferne Wiederholungen und Füllwörter, behalte aber den Stil bei.')"
                    >
                      Straffen
                    </button>
                  </div>
                </template>
                <template x-if="rightTab === 'workshop'">
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      class="btn btn-xs btn-outline"
                      x-on:click="sendAiQuick('Prüfe den 3-Akt-Plot im YAML-Header auf Spannung, Logik und klare Pointe.')"
                    >
                      3-Akt-Plot prüfen
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-outline"
                      x-on:click="sendAiQuick('Schreibe die nächste knappe Dialog-Szene (~150 Wörter) passend zum Plot in Studio-Syntax.')"
                    >
                      Nächste Szene
                    </button>
                  </div>
                </template>
              </div>

              {/* Messages */}
              <div class="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
                <template x-for="(msg, idx) in activeAiMessages" x-bind:key="idx">
                  <div
                    class="p-2.5 rounded-lg border space-y-1.5"
                    x-bind:class="msg.role === 'user' ? 'bg-primary/10 border-primary/20 ml-6' : 'bg-base-100 border-base-content/10 mr-4'"
                  >
                    <div class="flex justify-between items-center gap-2">
                      <span
                        class="font-semibold opacity-75"
                        x-text="msg.role === 'user' ? 'Du' : (rightTab === 'lektor' ? '✒️ Lektor' : '🧠 Werkstatt')"
                      />
                      <div x-show="msg.role === 'assistant'" class="flex gap-1" style="display: none;">
                        <button type="button" class="btn btn-xs btn-ghost" x-on:click="copyAiReply(msg.content)" title="Antwort kopieren">
                          📋
                        </button>
                        <button
                          type="button"
                          class="btn btn-xs btn-outline"
                          x-on:click="applyAiSnippetToEditor(msg)"
                          title="Original-Kontext/Auswahl merken und Antwort sauber übernehmen"
                        >
                          ↙ Übernehmen
                        </button>
                      </div>
                    </div>
                    <div class="whitespace-pre-wrap leading-relaxed font-sans" x-text="msg.content" />
                  </div>
                </template>
                <div x-show="aiLoading" class="p-2 text-xs opacity-70 flex items-center gap-2" style="display: none;">
                  <span class="loading loading-spinner loading-xs" />
                  <span>Denke nach...</span>
                </div>
              </div>

              {/* Input */}
              <form x-on:submit="sendAiPrompt" class="p-3 bg-base-100 border-t border-base-content/10 flex gap-2 shrink-0">
                <textarea
                  id="sb-ai-input"
                  rows={1}
                  class="textarea textarea-xs textarea-bordered flex-1 min-h-[44px] max-h-36 text-xs leading-snug resize-none"
                  placeholder="Anweisung an Werkstatt oder Lektorat..."
                  x-model="aiInputDraft"
                  x-on:keydown="handleAiKeydown"
                  x-on:input="autoResizeAiInput($event.target)"
                />
                <button type="submit" class="btn btn-xs btn-primary self-end" x-bind:disabled="aiLoading">
                  Senden
                </button>
              </form>
            </div>

            {/* Tab 6: Render (2-Min Vormischung, Full Audio + SRT/ASS + Media Uploads) */}
            <div x-show="rightTab === 'render'" class="flex-1 overflow-y-auto p-3 space-y-3 text-xs" style="display: none;">
              <div class="p-3 rounded-lg bg-base-100 border border-base-content/10 space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-bold text-sm">🎧 Audio-Montage &amp; Untertitel</h3>
                  <span class="opacity-70 font-mono" x-text="'Atmo: ' + (meta.atmo_audio || 'keine')" />
                </div>
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    class="btn btn-xs btn-outline"
                    x-bind:disabled="renderLoading || !ttsAvailable"
                    x-on:click="startRender('preview2m')"
                  >
                    ▶ 2-Min.-Vormischung
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs btn-primary"
                    x-bind:disabled="renderLoading || !ttsAvailable"
                    x-on:click="startRender('full_audio')"
                  >
                    🎧 Voll-Audio + SRT/ASS
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs btn-outline"
                    x-bind:disabled="renderLoading || !ttsAvailable"
                    x-on:click="startRender('preview2m_video')"
                  >
                    🎞 2-Min.-Video (MP4)
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs btn-secondary"
                    x-bind:disabled="renderLoading || !ttsAvailable"
                    x-on:click="startRender('full_video')"
                  >
                    🎥 Voll-Video (1080p MP4)
                  </button>
                </div>
                <div x-show="renderLoading" class="space-y-1 pt-1" style="display: none;">
                  <div class="flex justify-between">
                    <span x-text="renderStatusLabel" />
                    <span class="font-mono" x-text="renderPercent + '%'" />
                  </div>
                  <progress class="progress progress-primary w-full h-2" x-bind:value="renderPercent" max="100" />
                </div>
                <div x-show="previewAudioUrl" class="pt-1" style="display: none;">
                  <p class="text-[11px] opacity-70 mb-1">Direkt-Vormischung anhören:</p>
                  <audio controls class="w-full h-9" x-bind:src="previewAudioUrl" />
                </div>
                <div x-show="previewVideoUrl" class="pt-1" style="display: none;">
                  <p class="text-[11px] opacity-70 mb-1">Video-Vorschau (1080p + Untertitel):</p>
                  <video controls class="w-full rounded-lg border border-base-content/15 max-h-64 bg-black" x-bind:src="previewVideoUrl" />
                </div>
              </div>

              <div class="p-3 rounded-lg bg-base-100 border border-base-content/10 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h4 class="font-semibold">🎨 Thumbnail (1280×720)</h4>
                  <div class="flex items-center gap-1.5">
                    <a
                      x-show="previewThumbnailUrl"
                      style="display: none;"
                      class="btn btn-xs btn-primary"
                      x-bind:href="exportDownloadUrl('thumbnail.jpg')"
                      download="thumbnail.jpg"
                    >
                      ⬇ Laden
                    </a>
                    <label class="btn btn-xs btn-outline cursor-pointer" x-bind:class="thumbnailLoading ? 'btn-disabled' : ''">
                      <span x-text="thumbnailLoading ? 'Rendere...' : '🖼 Hintergrund wählen & rendern'" />
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp"
                        class="hidden"
                        x-bind:disabled="thumbnailLoading"
                        x-on:change="renderThumbnailFromFile($event)"
                      />
                    </label>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <span class="opacity-70 shrink-0">Subline:</span>
                  <input
                    type="text"
                    class="input input-xs input-bordered w-full font-mono"
                    x-model="thumbnailSubline"
                    placeholder="CYBERPUNK-NOIR HÖRSPIEL"
                  />
                </div>
                <div x-show="previewThumbnailUrl" class="pt-1" style="display: none;">
                  <img
                    x-bind:src="previewThumbnailUrl"
                    alt="Thumbnail-Vorschau"
                    class="w-full rounded-lg border border-base-content/15 max-h-56 object-contain bg-black"
                  />
                </div>
              </div>

              <div class="p-3 rounded-lg bg-base-100 border border-base-content/10 space-y-2">
                <h4 class="font-semibold">Fertige Export-Dateien</h4>
                <div x-show="exportsList.length === 0" class="opacity-60">Noch keine Exporte für diese Episode gerendert.</div>
                <div class="space-y-1.5">
                  <template x-for="f in exportsList" x-bind:key="f.fileName">
                    <div class="flex items-center justify-between gap-2 p-2 rounded bg-base-200/60">
                      <span class="font-mono truncate" x-text="f.fileName" />
                      <div class="flex items-center gap-1.5 shrink-0">
                        <span class="opacity-60 font-mono" x-text="formatKb(f.sizeBytes)" />
                        <a
                          class="btn btn-xs btn-outline"
                          x-bind:href="exportDownloadUrl(f.fileName)"
                          x-bind:download="f.fileName"
                        >
                          ⬇ Laden
                        </a>
                        <button
                          type="button"
                          class="btn btn-xs btn-ghost text-error"
                          title="Export-Datei löschen"
                          x-on:click="deleteExportFile(f.fileName)"
                        >
                          🗑
                        </button>
                      </div>
                    </div>
                  </template>
                </div>
              </div>

              <div class="p-3 rounded-lg bg-base-100 border border-base-content/10 space-y-2.5">
                <h4 class="font-semibold">🎞 Loops &amp; Atmo-Dateien (für Phase 4 &amp; Mix)</h4>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between">
                      <span class="font-medium">Atmo-Audio (.mp3/.wav)</span>
                      <label class="btn btn-xs btn-outline cursor-pointer">
                        ＋ Upload
                        <input type="file" accept=".mp3,.wav,.ogg" class="hidden" x-on:change="uploadMediaAsset('atmo', $event)" />
                      </label>
                    </div>
                    <div class="text-[11px] font-mono opacity-80 space-y-0.5">
                      <template x-for="m in mediaAssets.atmo" x-bind:key="'a-' + m.fileName">
                        <div class="flex items-center justify-between gap-1">
                          <span class="truncate" x-text="'• ' + m.fileName" />
                          <button
                            type="button"
                            class="btn btn-xs btn-ghost text-error px-1 min-h-0 h-5"
                            title="Atmo-Datei löschen"
                            x-on:click="deleteMediaAsset('atmo', m.fileName)"
                          >
                            🗑
                          </button>
                        </div>
                      </template>
                      <div x-show="(mediaAssets.atmo || []).length === 0" class="opacity-50">(leer)</div>
                    </div>
                  </div>
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between">
                      <span class="font-medium">Video-Loops (.mp4)</span>
                      <label class="btn btn-xs btn-outline cursor-pointer">
                        ＋ Upload
                        <input type="file" accept=".mp4,.webm,.mov" class="hidden" x-on:change="uploadMediaAsset('loops', $event)" />
                      </label>
                    </div>
                    <div class="text-[11px] font-mono opacity-80 space-y-0.5">
                      <template x-for="m in mediaAssets.loops" x-bind:key="'l-' + m.fileName">
                        <div class="flex items-center justify-between gap-1">
                          <span class="truncate" x-text="'• ' + m.fileName" />
                          <button
                            type="button"
                            class="btn btn-xs btn-ghost text-error px-1 min-h-0 h-5"
                            title="Loop-Datei löschen"
                            x-on:click="deleteMediaAsset('loops', m.fileName)"
                          >
                            🗑
                          </button>
                        </div>
                      </template>
                      <div x-show="(mediaAssets.loops || []).length === 0" class="opacity-50">(leer)</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
};
