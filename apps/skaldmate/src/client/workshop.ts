/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { allowExtrasToMode, type SessionItem, type SkaldStore, WORKSHOP_STORAGE_KEY, type WorkshopMessage } from "./types.ts";

export function createWorkshopMethods(): ThisType<SkaldStore> {
  return {
    autoResizeWorkshopInput(event?: Event) {
      this.resizeTextarea(
        (event?.target as HTMLElement | null) || document.getElementById("skald-workshop-input"),
      );
    },

    handleWorkshopKeydown(event: KeyboardEvent) {
      if (!this.shouldSubmitOnEnter(event)) return;
      event.preventDefault();
      void this.sendWorkshop();
    },

    get workshopAsideStyle(): string {
      return this.showWorkshop ? `--workshop-width: ${this.workshopWidth}px` : `display: none; --workshop-width: ${this.workshopWidth}px`;
    },

    startWorkshopResize(event: MouseEvent) {
      if (!event || globalThis.innerWidth < 768) return;
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = this.workshopWidth;
      this.workshopResizing = true;

      const onMove = (moveEvent: MouseEvent) => {
        const delta = startX - moveEvent.clientX;
        const maxWidth = Math.min(900, Math.floor(globalThis.innerWidth * 0.7));
        this.workshopWidth = Math.max(300, Math.min(maxWidth, startWidth + delta));
      };

      const onUp = () => {
        this.workshopResizing = false;
        try {
          localStorage.setItem("skaldmate_workshop_width_v1", String(this.workshopWidth));
        } catch {
          // Ignore storage errors
        }
        globalThis.removeEventListener("mousemove", onMove);
        globalThis.removeEventListener("mouseup", onUp);
      };

      globalThis.addEventListener("mousemove", onMove);
      globalThis.addEventListener("mouseup", onUp);
    },

    resetWorkshopWidth() {
      this.workshopWidth = 384;
      try {
        localStorage.setItem("skaldmate_workshop_width_v1", "384");
      } catch {
        // Ignore storage errors
      }
    },

    toggleWorkshop() {
      this.showWorkshop = !this.showWorkshop;
    },

    persistWorkshopMessages() {
      try {
        localStorage.setItem(WORKSHOP_STORAGE_KEY, JSON.stringify(this.workshopMessages));
      } catch {
        // ignore storage quota errors
      }
    },

    clearWorkshop() {
      this.workshopMessages = [];
      try {
        localStorage.removeItem(WORKSHOP_STORAGE_KEY);
      } catch {
        // ignore
      }
    },

    toggleWorkshopPrompt() {
      this.showWorkshopPrompt = !this.showWorkshopPrompt;
    },

    saveWorkshopPrompt() {
      try {
        localStorage.setItem("skaldmate_workshop_prompt_v1", this.workshopSystemPrompt || "");
      } catch {
        // ignore
      }
    },

    resetWorkshopPrompt() {
      this.workshopSystemPrompt = this.workshopDefaultPrompt || "";
      try {
        localStorage.removeItem("skaldmate_workshop_prompt_v1");
      } catch {
        // ignore
      }
    },

    onWorkshopDragOver(event: DragEvent) {
      event?.preventDefault?.();
    },

    handleWorkshopFileSelect(event: Event) {
      const target = event?.target as HTMLInputElement | null;
      const file = target?.files?.[0];
      if (file) this.processWorkshopImageFile(file);
      if (target) target.value = "";
    },

    handleWorkshopPaste(event: ClipboardEvent) {
      const items = event?.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          const file = items[i].getAsFile();
          if (file) {
            event.preventDefault();
            this.processWorkshopImageFile(file);
            return;
          }
        }
      }
    },

    handleWorkshopDrop(event: DragEvent) {
      event?.preventDefault?.();
      const file = event?.dataTransfer?.files?.[0];
      if (file && file.type.startsWith("image/")) {
        this.processWorkshopImageFile(file);
      }
    },

    clearWorkshopAttachedImage() {
      this.workshopAttachedImage = null;
    },

    processWorkshopImageFile(file: File) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const src = e.target?.result;
        if (typeof src !== "string") return;
        const img = new Image();
        img.onload = () => {
          const MAX_DIM = 1200;
          let width = img.width;
          let height = img.height;
          if (width > MAX_DIM || height > MAX_DIM) {
            if (width > height) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            } else {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, width, height);
          this.workshopAttachedImage = canvas.toDataURL("image/jpeg", 0.82);
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    },

    async sendWorkshop(event?: Event) {
      event?.preventDefault?.();
      const text = this.workshopInput.trim();
      const image = this.workshopAttachedImage;
      if ((!text && !image) || this.workshopLoading) return;
      if (this.workshopModelId) {
        localStorage.setItem("skaldmate_workshop_model_v1", this.workshopModelId);
      }
      const userMsg: WorkshopMessage = {
        role: "user",
        content: text || "Bitte analysiere dieses Bild.",
        image: image || undefined,
      };
      this.workshopMessages = [...this.workshopMessages, userMsg];
      this.persistWorkshopMessages();
      this.workshopInput = "";
      this.workshopAttachedImage = null;
      const wsInputEl = document.getElementById("skald-workshop-input");
      if (wsInputEl) wsInputEl.style.height = "auto";
      this.workshopLoading = true;
      try {
        const recent = this.workshopMessages.slice(-20);
        let latestImgIdx = -1;
        for (let i = recent.length - 1; i >= 0; i--) {
          if (recent[i].image) {
            latestImgIdx = i;
            break;
          }
        }
        const payloadMessages = recent.map((m, idx) => ({
          role: m.role,
          content: m.content,
          image: idx === latestImgIdx ? m.image : undefined,
        }));
        const res = await fetch("./api/workshop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelId: this.workshopModelId || this.activeSession?.modelId || this.newSessionForm.modelId || undefined,
            customSystemPrompt: typeof this.workshopSystemPrompt === "string" ? this.workshopSystemPrompt : undefined,
            context: {
              activeSessionId: this.activeSession?.id || undefined,
              activeSessionTitle: this.activeSession?.title || undefined,
              activeLocationId: this.activeSession?.locationId || undefined,
              sidebarTab: this.sidebarTab || undefined,
              viewMode: this.viewMode || undefined,
            },
            messages: payloadMessages,
          }),
        });
        const rawText = await res.text();
        let data: { error?: string; reply?: string; toolsUsed?: string[]; mutated?: boolean } = {};
        try {
          data = rawText ? (JSON.parse(rawText) as typeof data) : {};
        } catch {
          data = { error: rawText.slice(0, 200) || `HTTP ${res.status}` };
        }
        if (!res.ok) {
          this.workshopMessages = [
            ...this.workshopMessages,
            { role: "assistant", content: "Fehler: " + (data.error || `HTTP ${res.status}`) },
          ];
          this.persistWorkshopMessages();
          return;
        }
        this.workshopMessages = [
          ...this.workshopMessages,
          {
            role: "assistant",
            content: data.reply || "",
            toolsUsed: data.toolsUsed || [],
          },
        ];
        this.persistWorkshopMessages();
        if (data.mutated) {
          const prevSessionId = this.activeSession?.id;
          await this.loadAll();
          if (prevSessionId) {
            const refreshed = this.sessions.find((s: SessionItem) => s.id === prevSessionId);
            if (refreshed) {
              this.activeSession = refreshed;
              this.sessionTitleDraft = refreshed.title || "";
              this.sessionGameMasterIdDraft = refreshed.gameMasterId || "chronist";
              this.sessionModelIdDraft = refreshed.modelId || "";
              this.sessionImageModelIdDraft = refreshed.imageModelId || "";
              this.sessionAllowExtrasDraft = allowExtrasToMode(refreshed.allowExtras);
              this.sessionAllowLocationsDraft = allowExtrasToMode(refreshed.allowLocations);
              this.storyTimeDraft = refreshed.storyTime || "";
              this.sceneStateDraft = refreshed.sceneState || "";
              this.gmNotesDraft = refreshed.gmNotes || "";
              this.compressedSummaryDraft = refreshed.compressedSummary || "";
            }
          }
        }
        this.$nextTick(() => {
          const el = document.getElementById("skald-workshop-thread");
          if (el) el.scrollTop = el.scrollHeight;
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Verbindungsfehler oder Timeout";
        this.workshopMessages = [
          ...this.workshopMessages,
          { role: "assistant", content: `Fehler bei Werkstatt-Anfrage: ${msg}` },
        ];
        this.persistWorkshopMessages();
      } finally {
        this.workshopLoading = false;
      }
    },
  };
}
