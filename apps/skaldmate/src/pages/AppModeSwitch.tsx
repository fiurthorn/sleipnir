/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

export const AppModeSwitch = () => (
  <div class="join border border-base-content/15 rounded-lg shrink-0" role="group" aria-label="Modus wechseln">
    <button
      type="button"
      class="btn btn-xs join-item px-2 gap-1"
      x-bind:class="$store.skaldApp.mode === 'skald' ? 'btn-primary font-medium' : 'btn-ghost'"
      x-on:click="$store.skaldApp.setMode('skald')"
      title="Rollenspiel & Storytelling (Skald)"
    >
      <span>🎭</span>
      <span class="hidden sm:inline">Skald</span>
    </button>
    <button
      type="button"
      class="btn btn-xs join-item px-2 gap-1"
      x-bind:class="$store.skaldApp.mode === 'chat' ? 'btn-primary font-medium' : 'btn-ghost'"
      x-on:click="$store.skaldApp.setMode('chat')"
      title="Freier Chat (Zero-Log, Local Store)"
    >
      <span>💬</span>
      <span class="hidden sm:inline">Freier Chat</span>
    </button>
  </div>
);
