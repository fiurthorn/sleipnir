/**
 * @project Sleipnir Stack / Components
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { HtmlEscapedString } from "hono/utils/html";
import { LOGO } from "../assets/icon.ts";

/**
 * Vollbild-Ladeoverlay mit animiertem Fiurthorn-Logo:
 * - Beim App-Start (`data-state="boot"`): 100 % blickdicht bis zur vollständigen Initialisierung.
 * - Bei blockierenden Aufrufen (`data-state="busy"`): 96 % transparent, sperrt die Oberfläche.
 */
export const LoadingOverlay = (): HtmlEscapedString | Promise<HtmlEscapedString> => {
  return (
    <div
      id="sleipnir-loading-overlay"
      data-state="boot"
      tabIndex={-1}
      role="status"
      aria-live="polite"
      aria-busy="true"
      class="sleipnir-loading-overlay"
    >
      <div class="sleipnir-wave-loader">
        <span class="sleipnir-wave-ring" aria-hidden="true" />
        <span class="sleipnir-wave-ring sleipnir-wave-ring-delay" aria-hidden="true" />
        <img
          src={LOGO}
          alt="Lädt …"
          class="sleipnir-wave-logo"
          draggable={false}
        />
      </div>
    </div>
  );
};
