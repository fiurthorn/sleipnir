/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Matter-Pairing-QR-Code-Overlay. */
export const MatterQrModal = () => (
  <div class="modal" x-bind:class="matterModalClass" x-show="showMatterQr" style="display: none;">
    <div class="modal-box max-w-md w-full flex flex-col gap-4">
      <div class="flex items-center justify-between gap-2">
        <h3 class="font-semibold text-sm uppercase tracking-wider opacity-80">Matter Bridge koppeln</h3>
        <button type="button" class="btn btn-xs btn-circle btn-ghost" aria-label="Schließen" x-on:click="closeMatterQr">✕</button>
      </div>
      <div class="flex flex-col sm:flex-row items-center gap-4">
        <img
          class="w-40 h-40 bg-white p-2 rounded-lg shrink-0 shadow-sm"
          alt="Matter QR-Code"
          x-bind:src="status.matter.qrDataUrl"
        />
        <div class="flex flex-col gap-2 text-xs min-w-0">
          <div class="opacity-80 leading-relaxed">
            In Google Home oder Apple Home: <strong>Gerät hinzufügen → Matter-kompatibles Gerät</strong>{" "}
            und den QR-Code scannen oder den Code manuell eingeben.
          </div>
          <div class="font-mono bg-base-200 rounded-lg px-3 py-2 border border-base-content/10">
            Code: <strong class="select-all" x-text="status.matter.manualPairingCode" />
          </div>
          <div class="font-mono opacity-55" x-text="matterIdsLabel" />
        </div>
      </div>
    </div>
    <div class="modal-backdrop" x-on:click="closeMatterQr" />
  </div>
);

/** Bestätigungs-Modal zum Ausschalten eines Aktors. */
export const ConfirmTurnOffModal = () => (
  <div class="modal" x-bind:class="confirmModalClass" x-show="hasConfirmOffDevice" style="display: none;">
    <div class="modal-box max-w-sm">
      <h3 class="font-bold text-base">Gerät ausschalten?</h3>
      <p class="py-3 text-sm opacity-80" x-text="confirmOffMessage" />
      <div class="modal-action">
        <button type="button" class="btn btn-sm btn-ghost" x-on:click="cancelTurnOff">Abbrechen</button>
        <button type="button" class="btn btn-sm btn-error" x-bind:disabled="busy" x-on:click="confirmTurnOff">
          Ausschalten
        </button>
      </div>
    </div>
    <div class="modal-backdrop" x-on:click="cancelTurnOff" />
  </div>
);
