/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { DatasetEvent, SessionItem, SessionMessage, SkaldStore } from "../types.ts";

/** Scroll-Verhalten, Nachrichten-Bearbeitung, Spielzug-Ausführung und Szenenbild-Generierung. */
export function createChatMessageMethods(): ThisType<SkaldStore> {
  return {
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
  };
}
