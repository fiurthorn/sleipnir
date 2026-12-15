/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MateSwitcher } from "@sleipnir/core";
import { FreeChatView } from "./FreeChatView.tsx";
import { SkaldChatView } from "./components/SkaldChatView.tsx";
import { SkaldEntityEditorView } from "./components/SkaldEntityEditorView.tsx";
import { SkaldHeader } from "./components/SkaldHeader.tsx";
import { SkaldHelpModal } from "./components/SkaldHelpModal.tsx";
import { SkaldHomeView } from "./components/SkaldHomeView.tsx";
import { SkaldNewSessionView } from "./components/SkaldNewSessionView.tsx";
import { SkaldOverlayModals } from "./components/SkaldOverlayModals.tsx";
import { SkaldSettingsModal } from "./components/SkaldSettingsModal.tsx";
import { SkaldSidebar } from "./components/SkaldSidebar.tsx";
import { SkaldWorkshopDrawer } from "./components/SkaldWorkshopDrawer.tsx";

/** Hauptseite von Skaldmate: kombiniert Sidebar, Hauptansichten, Werkstatt-Drawer, Modale und FreeChat. */
export const SkaldPage = () => {
  return (
    <div class="flex flex-col h-dvh overflow-hidden bg-base-100">
      <MateSwitcher current="skald" />
      <div
        x-data="skaldmate"
        x-show="$store.skaldApp.mode === 'skald'"
        x-on:click="closeMessageMenu"
        class="flex flex-1 min-h-0 overflow-hidden relative"
      >
        {/* Mobile Backdrop */}
        <div
          x-show="mobileMenuOpen"
          x-on:click="closeMobileMenu"
          class="fixed inset-0 bg-black/50 z-40 md:hidden"
          style="display: none;"
        />

        <SkaldSidebar />

        <main class="flex-1 min-h-0 flex flex-col overflow-hidden bg-base-100">
          <SkaldHeader />
          <SkaldHomeView />
          <SkaldEntityEditorView />
          <SkaldNewSessionView />
          <SkaldChatView />
        </main>

        <SkaldWorkshopDrawer />
        <SkaldHelpModal />
        <SkaldOverlayModals />
        <SkaldSettingsModal />
      </div>
      <div
        x-data="freeChat"
        x-show="$store.skaldApp.mode === 'chat'"
        class="flex flex-1 min-h-0 overflow-hidden relative"
        style="display: none;"
      >
        <FreeChatView />
      </div>
    </div>
  );
};
