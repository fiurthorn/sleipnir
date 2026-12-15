/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { allowExtrasToMode, type DatasetEvent, modeToAllowExtras, type SessionItem, type SkaldStore } from "../types.ts";

/** Session-Erstellung, -Auswahl, -Klonen und -Löschung. */
export function createChatSessionMethods(): ThisType<SkaldStore> {
  return {
    isCharSelectedForNew(id: string): boolean {
      return this.newSessionForm.characterIds.includes(id);
    },

    toggleNewSessionChar(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id) return;
      if (this.newSessionForm.characterIds.includes(id)) {
        this.newSessionForm.characterIds = this.newSessionForm.characterIds.filter((x) => x !== id);
      } else {
        this.newSessionForm.characterIds = [...this.newSessionForm.characterIds, id];
      }
    },

    async createSession(event?: Event) {
      event?.preventDefault?.();
      if (this.creatingSession) return;
      this.creatingSession = true;
      try {
        const { allowExtrasMode, allowLocationsMode, ...sessionPayload } = this.newSessionForm;
        const res = await fetch("./api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...sessionPayload,
            allowExtras: modeToAllowExtras(allowExtrasMode),
            allowLocations: modeToAllowExtras(allowLocationsMode),
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          alert(errData.error || "Aktion fehlgeschlagen.");
          return;
        }
        const data = (await res.json()) as { item: SessionItem };
        this.sessions = [data.item, ...this.sessions];
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionGameMasterIdDraft = data.item.gameMasterId || "chronist";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
        this.sessionAllowLocationsDraft = allowExtrasToMode(data.item.allowLocations);
        this.storyTimeDraft = data.item.storyTime || "";
        this.sceneStateDraft = data.item.sceneState || "";
        this.gmNotesDraft = data.item.gmNotes || "";
        this.compressedSummaryDraft = data.item.compressedSummary || "";
        this.newSessionForm.title = "";
        this.newSessionForm.openingMessage = "";
        this.viewMode = "chat";
        this.scrollToBottom();
      } finally {
        this.creatingSession = false;
      }
    },

    selectSession(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      const found = this.sessions.find((s) => s.id === id);
      if (!found) return;
      this.activeSession = found;
      this.sessionTitleDraft = found.title || "";
      this.sessionGameMasterIdDraft = found.gameMasterId || "chronist";
      this.sessionModelIdDraft = found.modelId || "";
      this.sessionImageModelIdDraft = found.imageModelId || "";
      this.sessionAllowExtrasDraft = allowExtrasToMode(found.allowExtras);
      this.sessionAllowLocationsDraft = allowExtrasToMode(found.allowLocations);
      this.sessionPromptPreview = "";
      this.storyTimeDraft = found.storyTime || "";
      this.sceneStateDraft = found.sceneState || "";
      this.gmNotesDraft = found.gmNotes || "";
      this.compressedSummaryDraft = found.compressedSummary || "";
      this.viewMode = "chat";
      this.mobileMenuOpen = false;
      this.scrollToBottom();
    },

    openCloneModal() {
      if (!this.activeSession?.id) return;
      this.cloneForm = {
        title: `${this.activeSession.title} (Kopie)`,
        includeHistory: true,
      };
      this.showCloneModal = true;
    },

    closeCloneModal() {
      this.showCloneModal = false;
    },

    async submitCloneSession(event?: Event) {
      event?.preventDefault?.();
      if (!this.activeSession?.id || this.cloneLoading) return;
      this.cloneLoading = true;
      try {
        const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/clone`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: this.cloneForm.title.trim() || `${this.activeSession.title} (Kopie)`,
            includeHistory: Boolean(this.cloneForm.includeHistory),
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          alert(errData.error || "Aktion fehlgeschlagen.");
          return;
        }
        const data = (await res.json()) as { item: SessionItem };
        this.sessions = [data.item, ...this.sessions];
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionGameMasterIdDraft = data.item.gameMasterId || "chronist";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
        this.sessionAllowLocationsDraft = allowExtrasToMode(data.item.allowLocations);
        this.storyTimeDraft = data.item.storyTime || "";
        this.sceneStateDraft = data.item.sceneState || "";
        this.gmNotesDraft = data.item.gmNotes || "";
        this.compressedSummaryDraft = data.item.compressedSummary || "";
        this.showCloneModal = false;
        this.showNotesPanel = false;
        this.notify(`Szene als "${data.item.title}" geklont.`);
        this.scrollToBottom();
      } finally {
        this.cloneLoading = false;
      }
    },

    async deleteActiveSession() {
      if (!this.activeSession?.id) return;
      const id = this.activeSession.id;
      if (!confirm(`Szene "${this.activeSession.title || id}" wirklich endgültig löschen?`)) return;
      await fetch(`./api/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
      this.sessions = this.sessions.filter((s) => s.id !== id);
      this.activeSession = this.sessions[0] || null;
      this.showNotesPanel = false;
      this.viewMode = this.activeSession ? "chat" : "new-session";
    },
  };
}
