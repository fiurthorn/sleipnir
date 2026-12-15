/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MateSwitcher } from "@sleipnir/core";
import { MailView } from "./MailView.tsx";
import { CollectionsModals } from "./components/CollectionsModals.tsx";
import { CollectionsView } from "./components/CollectionsView.tsx";
import { KanbanView } from "./components/KanbanView.tsx";
import { NotesEditorView } from "./components/NotesEditorView.tsx";
import { NotesHeader } from "./components/NotesHeader.tsx";
import { NotesModals } from "./components/NotesModals.tsx";
import { NotesSidebar } from "./components/NotesSidebar.tsx";

/** Hauptseite von Notemate: kombiniert Sidebar, Header, Notizen/Kanban/Daten/Mail-Views und Modale. */
export const NotesPage = () => {
  return (
    <div class="flex flex-col h-dvh overflow-hidden">
      <MateSwitcher current="notes" />
      <div
        x-data="notemate"
        x-bind:data-app-mode="appMode"
        class="flex-1 min-h-0 flex overflow-hidden"
      >
        {/* Mobile Backdrop */}
        <div
          x-show="mobileMenuOpen"
          x-on:click="mobileMenuOpen = false"
          class="fixed inset-0 bg-black/50 z-40 md:hidden"
          style="display: none;"
        />

        <NotesSidebar />

        {/* Main Workspace Area */}
        <main class="flex-1 min-h-0 min-w-0 flex flex-col bg-base-100 overflow-hidden relative">
          <NotesHeader />
          <NotesEditorView />
          <KanbanView />
          <CollectionsView />
          <MailView />
        </main>

        <NotesModals />
        <CollectionsModals />
      </div>
    </div>
  );
};
