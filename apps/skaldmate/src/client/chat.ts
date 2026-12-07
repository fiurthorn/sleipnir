/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { allowExtrasToMode, type DatasetEvent, modeToAllowExtras, type SessionItem, type SessionMessage, type SkaldStore } from "./types.ts";

export function createChatMethods(): ThisType<SkaldStore> {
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

    getChatScrollContainer(): HTMLElement | null {
      return document.getElementById("skald-thread");
    },

    onThreadScroll(event: Event) {
      if (this.viewMode !== "chat" || this.showNotesPanel || this.speakingMessageId) {
        this.headerHidden = false;
        return;
      }
      const el = event?.target as HTMLElement | null;
      if (!el) return;
      const st = el.scrollTop;
      const now = Date.now();
      const delta = st - this.lastThreadScrollTop;
      this.lastThreadScrollTop = st;
      if (now - this.headerToggleAt < 240) return;
      if (st <= 24) {
        if (this.headerHidden) {
          this.headerHidden = false;
          this.headerToggleAt = now;
        }
        return;
      }
      if (delta > 12 && !this.headerHidden) {
        this.headerHidden = true;
        this.headerToggleAt = now;
      } else if (delta < -8 && this.headerHidden) {
        this.headerHidden = false;
        this.headerToggleAt = now;
      }
    },

    scrollToBottom() {
      this.$nextTick(() => {
        requestAnimationFrame(() => {
          const el = this.getChatScrollContainer();
          if (el) {
            el.scrollTop = el.scrollHeight;
            this.lastThreadScrollTop = el.scrollTop;
          }
        });
      });
    },

    scrollToMessageStart(messageId?: string) {
      this.$nextTick(() => {
        const container = this.getChatScrollContainer();
        if (!container) return;
        const target = messageId ? container.querySelector(`[data-msg-id="${CSS.escape(messageId)}"]`) : null;
        if (!target) {
          container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
          return;
        }
        const containerRect = container.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const offsetTop = targetRect.top - containerRect.top + container.scrollTop - 16;
        container.scrollTo({
          top: Math.max(0, offsetTop),
          behavior: "smooth",
        });
      });
    },

    markFreshMessages(addedMessages: SessionMessage[]) {
      if (this.freshMessageTimer !== null) {
        clearTimeout(this.freshMessageTimer);
        this.freshMessageTimer = null;
      }
      const delays: Record<string, number> = {};
      let aiIndex = 0;
      for (const msg of addedMessages) {
        if (msg.kind === "user") {
          delays[msg.id] = 0;
          continue;
        }
        delays[msg.id] = Math.min(aiIndex * 160, 640);
        aiIndex += 1;
      }
      this.freshMessageDelays = delays;
      this.freshMessageTimer = setTimeout(() => {
        this.freshMessageDelays = {};
        this.freshMessageTimer = null;
      }, 1500);
    },

    isFreshMessage(messageId: string): boolean {
      return Object.prototype.hasOwnProperty.call(this.freshMessageDelays, messageId);
    },

    freshMessageStyle(messageId: string): string {
      if (!this.isFreshMessage(messageId)) return "";
      const delay = this.freshMessageDelays[messageId] || 0;
      return `animation-delay: ${delay}ms`;
    },

    resizeTextarea(el: HTMLElement | null) {
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    },

    shouldSubmitOnEnter(event: KeyboardEvent): boolean {
      if (event.key !== "Enter" || event.shiftKey) return false;
      const isMobileTouch = typeof window !== "undefined" && (
        (typeof globalThis.matchMedia === "function" && globalThis.matchMedia("(pointer: coarse)").matches) ||
        (navigator.maxTouchPoints > 0 && globalThis.innerWidth < 768)
      );
      return !(isMobileTouch && !event.ctrlKey && !event.metaKey);
    },

    autoResizeChatInput(event?: Event) {
      this.resizeTextarea(
        (event?.target as HTMLElement | null) || document.getElementById("skald-chat-input"),
      );
    },

    handleChatKeydown(event: KeyboardEvent) {
      if (!this.shouldSubmitOnEnter(event)) return;
      event.preventDefault();
      void this.sendTurn();
    },

    toggleMessageMenu(messageId: string, event?: Event) {
      event?.stopPropagation?.();
      this.openMessageMenuId = this.openMessageMenuId === messageId ? "" : messageId;
    },

    closeMessageMenu() {
      this.openMessageMenuId = "";
    },

    messageGroupClass(messageId: string): string {
      const classes: string[] = [];
      if (this.isFreshMessage(messageId)) {
        classes.push("skald-msg-enter");
      }
      if (this.openMessageMenuId === messageId) {
        classes.push("relative z-50");
      }
      return classes.join(" ");
    },

    startEditMessage(msg: SessionMessage, event?: Event) {
      if (!msg?.id) return;
      this.openMessageMenuId = "";
      const target = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
      const details = target?.closest("[data-msg-id]")?.querySelector("details");
      if (details instanceof HTMLDetailsElement) {
        details.open = true;
      }
      this.editingMessageId = msg.id;
      this.editingMessageContent = msg.content || "";
    },

    cancelEditMessage() {
      this.editingMessageId = "";
      this.editingMessageContent = "";
    },

    async saveEditedMessage() {
      if (!this.activeSession?.id || !this.editingMessageId) return;
      const content = this.editingMessageContent.trim();
      if (!content) return;
      const res = await fetch(
        `./api/sessions/${encodeURIComponent(this.activeSession.id)}/messages/${encodeURIComponent(this.editingMessageId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
        },
      );
      const data = (await res.json()) as { error?: string; item: SessionItem };
      if (!res.ok) {
        alert(data.error || "Nachricht konnte nicht gespeichert werden");
        return;
      }
      this.activeSession = data.item;
      this.sessions = this.sessions.map((s) => (s.id === data.item.id ? data.item : s));
      this.cancelEditMessage();
    },

    async deleteChatMessage(messageId: string, fromHere = false) {
      if (!this.activeSession?.id || !messageId) return;
      this.openMessageMenuId = "";
      const question = fromHere ? "Diese Nachricht und alle nachfolgenden Antworten entfernen?" : "Diese Nachricht wirklich löschen?";
      if (!confirm(question)) return;
      const suffix = fromHere ? "?fromHere=1" : "";
      const res = await fetch(
        `./api/sessions/${encodeURIComponent(this.activeSession.id)}/messages/${encodeURIComponent(messageId)}${suffix}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as { error?: string; item: SessionItem };
      if (!res.ok) {
        alert(data.error || "Nachricht konnte nicht gelöscht werden");
        return;
      }
      if (this.editingMessageId === messageId) {
        this.cancelEditMessage();
      }
      this.activeSession = data.item;
      this.sessions = this.sessions.map((s) => (s.id === data.item.id ? data.item : s));
    },

    async sendTurn(event?: Event) {
      event?.preventDefault?.();
      const msg = this.chatInput.trim();
      if (!msg || !this.activeSession || this.turnLoading) return;
      this.chatInput = "";
      const inputEl = document.getElementById("skald-chat-input");
      if (inputEl) inputEl.style.height = "";
      await this.executeTurn({ message: msg });
    },

    async continueScene() {
      if (!this.activeSession || this.turnLoading) return;
      await this.executeTurn({});
    },

    async nudgeCharacter(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id || !this.activeSession || this.turnLoading) return;
      this.showNotesPanel = false;
      await this.executeTurn({ forceCharacterId: id });
    },

    async addCharacterToActiveSession(event: DatasetEvent) {
      event?.stopPropagation?.();
      const id = event?.currentTarget?.dataset?.id;
      if (!id || !this.activeSession) return;
      const currentIds = Array.isArray(this.activeSession.characterIds) ? this.activeSession.characterIds : [];
      if (currentIds.includes(id)) return;
      const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterIds: [...currentIds, id],
        }),
      });
      const data = (await res.json()) as { error?: string; item: SessionItem };
      if (!res.ok) {
        alert(data.error || "Charakter konnte nicht hinzugefügt werden");
        return;
      }
      this.activeSession = data.item;
      this.sessions = this.sessions.map((s) => (s.id === data.item.id ? data.item : s));
      const char = this.characters.find((c) => c.id === id);
      this.notify(`${char?.name || id} zur Szene "${data.item.title}" hinzugefügt.`);
    },

    async executeTurn(payload: { message?: string; forceCharacterId?: string }) {
      if (!this.activeSession) return;
      const prevIds = new Set((this.activeSession.messages || []).map((m) => m.id));
      this.turnLoading = true;
      this.scrollToBottom();
      try {
        const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/turn`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const rawText = await res.text();
        let data: { error?: string; session?: SessionItem } = {};
        try {
          data = rawText ? (JSON.parse(rawText) as typeof data) : {};
        } catch {
          data = { error: rawText.slice(0, 200) || `HTTP ${res.status}` };
        }
        if (!res.ok || !data.session) {
          alert(data.error || "Fehler beim Turn");
          return;
        }
        const nextSession = data.session;
        const added = (nextSession.messages || []).filter((m) => !prevIds.has(m.id));
        this.markFreshMessages(added);
        this.activeSession = nextSession;
        this.storyTimeDraft = nextSession.storyTime || "";
        this.sceneStateDraft = nextSession.sceneState || "";
        this.gmNotesDraft = nextSession.gmNotes || "";
        this.compressedSummaryDraft = nextSession.compressedSummary || "";
        this.sessions = this.sessions.map((s) => (s.id === nextSession.id ? nextSession : s));
        const firstReadTarget = added.find((m) => m.kind !== "user") || added[0];
        this.scrollToMessageStart(firstReadTarget?.id);
      } catch (err) {
        alert(err instanceof Error ? err.message : "Verbindungsfehler beim Turn");
      } finally {
        this.turnLoading = false;
      }
    },

    async generateSceneImage() {
      if (!this.activeSession || this.imageLoading) return;
      const prevIds = new Set((this.activeSession.messages || []).map((m) => m.id));
      this.imageLoading = true;
      try {
        const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/scene-image`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const data = (await res.json()) as { error?: string; session?: SessionItem };
        if (!res.ok || !data.session) {
          alert(data.error || "Bildgenerierung fehlgeschlagen");
          return;
        }
        const nextSession = data.session;
        const added = (nextSession.messages || []).filter((m) => !prevIds.has(m.id));
        this.markFreshMessages(added);
        this.activeSession = nextSession;
        this.sessions = this.sessions.map((s) => (s.id === nextSession.id ? nextSession : s));
        const firstReadTarget = added[0];
        this.scrollToMessageStart(firstReadTarget?.id);
      } finally {
        this.imageLoading = false;
      }
    },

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
