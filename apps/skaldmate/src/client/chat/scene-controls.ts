/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { allowExtrasToMode, type DatasetEvent, modeToAllowExtras, type SessionItem, type SkaldStore } from "../types.ts";

/** Szenen-Notiz-Drawer, Pull-to-Sync, Zustand/Inventar/Ortswechsel und NoteMate-Export. */
export function createChatSceneControlMethods(): ThisType<SkaldStore> {
  return {
    toggleNotesPanel() {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      this.showNotesPanel = !this.showNotesPanel;
      if (this.showNotesPanel) {
        void this.loadSessionPromptPreview();
        void this.refreshLatestAudioExport();
      }
    },

    async loadSessionPromptPreview() {
      if (!this.activeSession?.id) return;
      this.sessionPromptLoading = true;
      try {
        const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/prompt-preview`);
        if (res.ok) {
          const data = (await res.json()) as { preview?: string };
          this.sessionPromptPreview = data.preview || "";
        }
      } finally {
        this.sessionPromptLoading = false;
      }
    },

    formatChatText(raw: string): string {
      const text = String(raw || "");
      const escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
      return escaped
        .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*\n]+)\*/g, '<em class="opacity-85">$1</em>')
        .replace(/\n/g, "<br>");
    },

    onThreadTouchStart(event: TouchEvent) {
      if (!this.activeSession || this.pullSyncing) return;
      const el = this.getChatScrollContainer();
      if (!el) return;
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 4;
      if (!atBottom) return;
      const touch = event?.touches?.[0];
      if (!touch) return;
      this.pullStartY = touch.clientY;
      this.pullDistance = 0;
    },

    onThreadTouchMove(event: TouchEvent) {
      if (!this.pullStartY || this.pullSyncing) return;
      const el = this.getChatScrollContainer();
      if (!el) return;
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 8;
      if (!atBottom && this.pullDistance === 0) {
        this.pullStartY = 0;
        return;
      }
      const touch = event?.touches?.[0];
      if (!touch) return;
      const dy = this.pullStartY - touch.clientY;
      this.pullDistance = dy > 0 ? Math.min(80, Math.round(dy * 0.45)) : 0;
    },

    async onThreadTouchEnd() {
      const shouldSync = this.pullDistance >= 48 && Boolean(this.activeSession) && !this.pullSyncing;
      this.pullStartY = 0;
      this.pullDistance = 0;
      if (shouldSync) {
        await this.syncActiveSession();
      }
    },

    async syncActiveSession() {
      const sessionId = this.activeSession?.id;
      if (!sessionId || this.pullSyncing) return;
      this.pullSyncing = true;
      try {
        await this.loadAll();
        const updated = this.sessions.find((s) => s.id === sessionId);
        if (updated) {
          this.activeSession = updated;
          this.sessionTitleDraft = updated.title || "";
          this.sessionGameMasterIdDraft = updated.gameMasterId || "chronist";
          this.sessionModelIdDraft = updated.modelId || "";
          this.sessionImageModelIdDraft = updated.imageModelId || "";
          this.storyTimeDraft = updated.storyTime || "";
          this.sceneStateDraft = updated.sceneState || "";
          this.gmNotesDraft = updated.gmNotes || "";
          this.compressedSummaryDraft = updated.compressedSummary || "";
          this.scrollToBottom();
        }
        this.notify("Chat synchronisiert.");
      } catch {
        this.notify("Synchronisation fehlgeschlagen.");
      } finally {
        this.pullSyncing = false;
      }
    },

    async saveSceneState() {
      if (!this.activeSession) return;
      const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: this.sessionTitleDraft,
          gameMasterId: this.sessionGameMasterIdDraft || undefined,
          modelId: this.sessionModelIdDraft || "",
          imageModelId: this.sessionImageModelIdDraft || "",
          allowExtras: modeToAllowExtras(this.sessionAllowExtrasDraft),
          allowLocations: modeToAllowExtras(this.sessionAllowLocationsDraft),
          storyTime: this.storyTimeDraft,
          sceneState: this.sceneStateDraft,
          gmNotes: this.gmNotesDraft,
          compressedSummary: this.compressedSummaryDraft,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: SessionItem };
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionGameMasterIdDraft = data.item.gameMasterId || "chronist";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
        this.sessionAllowLocationsDraft = allowExtrasToMode(data.item.allowLocations);
        this.sessions = this.sessions.map((s) => (s.id === data.item.id ? data.item : s));
        void this.loadSessionPromptPreview();
        this.notify("Szenenzustand & Notizen gespeichert.");
      }
    },

    async addInventoryItem(event?: Event) {
      event?.preventDefault?.();
      const item = this.newInventoryItem.trim();
      if (!item || !this.activeSession) return;
      const current = Array.isArray(this.activeSession.inventory) ? this.activeSession.inventory : [];
      if (current.some((x) => x.toLowerCase() === item.toLowerCase())) {
        this.newInventoryItem = "";
        return;
      }
      const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inventory: [...current, item] }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: SessionItem };
        this.activeSession = data.item;
        this.sessions = this.sessions.map((s) => (s.id === data.item.id ? data.item : s));
        this.newInventoryItem = "";
      }
    },

    async removeInventoryItem(event: DatasetEvent) {
      const target = event?.currentTarget?.dataset?.item;
      if (!target || !this.activeSession) return;
      const current = Array.isArray(this.activeSession.inventory) ? this.activeSession.inventory : [];
      const next = current.filter((x) => x !== target);
      const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inventory: next }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: SessionItem };
        this.activeSession = data.item;
        this.sessions = this.sessions.map((s) => (s.id === data.item.id ? data.item : s));
      }
    },

    async changeSessionLocation(event: Event) {
      const nextLocId = (event?.target as HTMLSelectElement | null)?.value;
      if (!this.activeSession || !nextLocId) return;
      const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationId: nextLocId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: SessionItem };
        this.activeSession = data.item;
        this.sessions = this.sessions.map((s) => (s.id === data.item.id ? data.item : s));
        this.notify("Ort der Szene gewechselt.", "info");
      }
    },

    async exportSessionToNotemate() {
      if (!this.activeSession?.id) return;
      const slug = String(this.activeSession.title || "geschichte")
        .toLowerCase()
        .replace(/ä/g, "ae")
        .replace(/ö/g, "oe")
        .replace(/ü/g, "ue")
        .replace(/ß/g, "ss")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "geschichte";
      const suggested = `Geschichten/${slug}.md`;
      const path = prompt("Zielpfad in NoteMate (z. B. Geschichten/... oder NSFW/Geschichten/...):", suggested);
      if (!path || !path.trim()) return;

      const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/export-notemate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: path.trim() }),
      });
      const data = (await res.json()) as { error?: string; path?: string };
      if (!res.ok) {
        alert(data.error || "Export nach NoteMate fehlgeschlagen");
        return;
      }
      this.notify(`Geschichte in NoteMate gespeichert: ${data.path}`);
    },

    async saveActiveSessionAsScene() {
      if (!this.activeSession) return;
      const res = await fetch("./api/scenes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: this.activeSession.title,
          locationId: this.activeSession.locationId,
          personaId: this.activeSession.personaId || undefined,
          characterIds: this.activeSession.characterIds || [],
          gameMasterId: this.activeSession.gameMasterId || "chronist",
          modelId: this.activeSession.modelId || undefined,
          imageModelId: this.activeSession.imageModelId || undefined,
          allowExtras: modeToAllowExtras(this.sessionAllowExtrasDraft),
          allowLocations: modeToAllowExtras(this.sessionAllowLocationsDraft),
          storyTime: this.storyTimeDraft || this.activeSession.storyTime || "",
          sceneState: this.sceneStateDraft || this.activeSession.sceneState || "",
          gmNotes: this.gmNotesDraft || this.activeSession.gmNotes || "",
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: { title: string } };
        await this.loadAll();
        this.notify(`Setup als Szene "${data.item.title}" gespeichert.`);
      }
    },
  };
}
