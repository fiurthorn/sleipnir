/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MateSwitcher } from "@sleipnir/core";
import { ScannerModal } from "../components/ScannerModal.tsx";
import { ScanArchiveView } from "./components/ScanArchiveView.tsx";
import { ScanEditModal } from "./components/ScanEditModal.tsx";
import { ScanHeader } from "./components/ScanHeader.tsx";
import { ScanNewView } from "./components/ScanNewView.tsx";
import { ScanSidebar } from "./components/ScanSidebar.tsx";

/** Hauptseite von Scanmate: kombiniert Sidebar, Archiv-/Scan-Ansichten, Scanner- und Edit-Modal. */
export function ScanPage({ basePath: _basePath }: { basePath: string }) {
  return (
    <div class="flex flex-col h-dvh overflow-hidden bg-base-100">
      <MateSwitcher current="scan" />
      <div
        x-data="scanApp"
        class="flex-1 min-h-0 flex overflow-hidden bg-base-100"
      >
        {/* ========================================================================= */}
        {/* MOBILE BACKDROP                                                           */}
        {/* ========================================================================= */}
        <div
          x-show="mobileMenuOpen"
          x-on:click="mobileMenuOpen = false"
          class="fixed inset-0 bg-black/50 z-40 md:hidden"
          style="display: none;"
        >
        </div>

        <ScanSidebar />

        <main class="flex-1 flex flex-col bg-base-100 overflow-hidden relative">
          <ScanHeader />
          <ScanArchiveView />
          <ScanNewView />
        </main>

        <ScannerModal />
        <ScanEditModal />
      </div>
    </div>
  );
}
