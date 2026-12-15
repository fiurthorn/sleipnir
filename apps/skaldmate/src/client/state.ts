/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { allowExtrasToMode, type DatasetEvent, mergeDescriptors, type ModelGroup, type ModelOption, type SkaldStore } from "./types.ts";
import { createLocationAndTagMethods } from "./state/location-tags.ts";

export { createInitialState } from "./state/initial-state.ts";

/** Erstellt Kern-State-, Init-, Navigations- und UI-Methoden des Skaldmate-Stores. */
export function createStateAndNavigationMethods(): ThisType<SkaldStore> {
  const core: Partial<SkaldStore> & ThisType<SkaldStore> = {
    groupModelsByProvider(models: ModelOption[]): ModelGroup[] {
      const groups = new Map<string, ModelGroup>();
      for (const m of models || []) {
        const key = m.provider || "default";
        let group = groups.get(key);
        if (!group) {
          group = { id: key, label: m.providerName || key, models: [] };
          groups.set(key, group);
        }
        group.models.push(m);
      }
      return Array.from(groups.values());
    },

    get textModelGroups(): ModelGroup[] {
      return this.groupModelsByProvider(this.textModels);
    },

    get imageModelGroups(): ModelGroup[] {
      return this.groupModelsByProvider(this.imageModels);
    },

    async copyEntityId(id: string) {
      if (!id) return;
      try {
        await navigator.clipboard.writeText(id);
        this.copiedId = id;
        setTimeout(() => {
          if (this.copiedId === id) this.copiedId = "";
        }, 1800);
      } catch {
        this.error = `Konnte ID nicht kopieren: ${id}`;
      }
    },

    async init() {
      this.setupSidebarTabDrag();
      this.refreshTtsVoices();
      void this.refreshSupertonicStatus();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        globalThis.speechSynthesis.addEventListener("voiceschanged", () => this.refreshTtsVoices());
      }
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", () => {
          if (document.hidden && this.ttsStopOnHide) this.stopSpeaking();
        });
      }
      if (typeof window !== "undefined") {
        globalThis.addEventListener("pagehide", () => {
          if (this.ttsStopOnHide) this.stopSpeaking();
        });
      }
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.addEventListener) {
        navigator.mediaDevices.addEventListener("devicechange", () => {
          this.ttsAudioDeviceDirty = true;
        });
      }
      await this.loadAll();
      this.restorePersistedState();
      this.$watch<{ id?: string } | null>("activeSession", (s) => {
        this.persistedSessionId = s?.id || "";
      });
      this.$watch<string>("charForm.id", (id) => {
        if (this.editorType === "character") this.persistedEditorId = id || "";
      });
      this.$watch<string>("personaForm.id", (id) => {
        if (this.editorType === "persona") this.persistedEditorId = id || "";
      });
      this.$watch<string>("locationForm.id", (id) => {
        if (this.editorType === "location") this.persistedEditorId = id || "";
      });
      this.$watch<string>("gmForm.id", (id) => {
        if (this.editorType === "gamemaster") this.persistedEditorId = id || "";
      });
      this.$watch<string>("sceneForm.id", (id) => {
        if (this.editorType === "scene") this.persistedEditorId = id || "";
      });
    },

    restorePersistedState() {
      const targetSession = this.persistedSessionId ? (this.sessions.find((s) => s.id === this.persistedSessionId) || null) : null;

      if (targetSession) {
        this.activeSession = targetSession;
        this.sessionTitleDraft = targetSession.title || "";
        this.sessionGameMasterIdDraft = targetSession.gameMasterId || "chronist";
        this.sessionModelIdDraft = targetSession.modelId || "";
        this.sessionImageModelIdDraft = targetSession.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(targetSession.allowExtras);
        this.sessionAllowLocationsDraft = allowExtrasToMode(targetSession.allowLocations);
        this.storyTimeDraft = targetSession.storyTime || "";
        this.sceneStateDraft = targetSession.sceneState || "";
        this.gmNotesDraft = targetSession.gmNotes || "";
        this.compressedSummaryDraft = targetSession.compressedSummary || "";
      } else {
        this.activeSession = null;
      }

      if (this.viewMode === "editor" && this.editorType) {
        const id = this.persistedEditorId;
        const fakeEvent = (entityId: string): DatasetEvent => ({
          currentTarget: { dataset: { id: entityId } },
        });
        if (this.editorType === "character") {
          if (id && this.characters.some((c) => c.id === id)) return this.editCharacterItem(fakeEvent(id));
          return this.newCharacterForm();
        }
        if (this.editorType === "persona") {
          if (id && this.personas.some((p) => p.id === id)) return this.editPersonaItem(fakeEvent(id));
          return this.newPersonaForm();
        }
        if (this.editorType === "location") {
          if (id && this.locations.some((l) => l.id === id)) return this.editLocationItem(fakeEvent(id));
          return this.newLocationForm();
        }
        if (this.editorType === "gamemaster") {
          if (id && this.gameMasters.some((g) => g.id === id)) return this.editGmItem(fakeEvent(id));
          return this.newGmForm();
        }
        if (this.editorType === "scene") {
          if (id && this.scenes.some((s) => s.id === id)) return this.editSceneItem(fakeEvent(id));
          return this.newSceneForm();
        }
      }

      if (this.viewMode === "new-session") {
        return;
      }

      if (this.viewMode === "chat" && targetSession) {
        this.scrollToBottom();
      } else {
        this.viewMode = "home";
      }
    },

    async loadAll() {
      const [cfgRes, pRes, cRes, lRes, gRes, scRes, sRes] = await Promise.all([
        fetch("./api/config"),
        fetch("./api/personas"),
        fetch("./api/characters"),
        fetch("./api/locations"),
        fetch("./api/gamemasters"),
        fetch("./api/scenes"),
        fetch("./api/sessions"),
      ]);
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as {
          models?: ModelOption[];
          defaultWorkshopPrompt?: string;
        };
        const models = cfg.models || [];
        this.workshopDefaultPrompt = cfg.defaultWorkshopPrompt || "";
        if (this.workshopSystemPrompt === null) {
          this.workshopSystemPrompt = this.workshopDefaultPrompt;
        }
        this.textModels = models.filter((m) => m.type === "text");
        this.imageModels = models.filter((m) => m.type === "image");
        if (!this.newSessionForm.modelId && this.textModels.length > 0) {
          this.newSessionForm.modelId = this.textModels[0].id;
        }
        if (!this.workshopModelId && this.textModels.length > 0) {
          this.workshopModelId = this.textModels[0].id;
        }
        if (!this.newSessionForm.imageModelId && this.imageModels.length > 0) {
          this.newSessionForm.imageModelId = this.imageModels[0].id;
        }
      }
      if (pRes.ok) {
        this.personas = ((await pRes.json()) as { items?: SkaldStore["personas"] }).items || [];
        if (!this.newSessionForm.personaId) {
          const def = this.personas.find((p) => p.isDefault);
          if (def) this.newSessionForm.personaId = def.id;
        }
      }
      if (cRes.ok) this.characters = ((await cRes.json()) as { items?: SkaldStore["characters"] }).items || [];
      if (lRes.ok) {
        this.locations = ((await lRes.json()) as { items?: SkaldStore["locations"] }).items || [];
        if (!this.newSessionForm.locationId && this.locations.length > 0) {
          this.newSessionForm.locationId = this.locations[0].id;
        }
      }
      if (gRes.ok) {
        this.gameMasters = ((await gRes.json()) as { items?: SkaldStore["gameMasters"] }).items || [];
        if (this.gameMasters.length > 0 && !this.gameMasters.some((g) => g.id === this.newSessionForm.gameMasterId)) {
          this.newSessionForm.gameMasterId = this.gameMasters[0].id;
        }
      }
      if (scRes.ok) this.scenes = ((await scRes.json()) as { items?: SkaldStore["scenes"] }).items || [];
      if (sRes.ok) this.sessions = ((await sRes.json()) as { items?: SkaldStore["sessions"] }).items || [];
    },

    openMobileMenu() {
      this.mobileMenuOpen = true;
    },
    closeMobileMenu() {
      this.mobileMenuOpen = false;
    },
    setTabSessions() {
      this.sidebarTab = "sessions";
    },
    setTabScenes() {
      this.sidebarTab = "scenes";
    },
    setTabCharacters() {
      this.sidebarTab = "characters";
    },
    setTabPersonas() {
      this.sidebarTab = "personas";
    },
    setTabLocations() {
      this.sidebarTab = "locations";
    },
    setTabGameMasters() {
      this.sidebarTab = "gamemasters";
    },

    scrollSidebarTabs(direction: number) {
      const el = document.getElementById("skald-sidebar-tabs");
      if (el) el.scrollBy({ left: direction * 140, behavior: "smooth" });
    },

    scrollSidebarTabsWheel(event: WheelEvent) {
      const el = document.getElementById("skald-sidebar-tabs");
      if (!el) return;
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (delta === 0) return;
      event.preventDefault();
      el.scrollLeft += delta;
    },

    setupSidebarTabDrag() {
      this.$nextTick(() => {
        const el = document.getElementById("skald-sidebar-tabs");
        if (!el || el.dataset.dragBound) return;
        el.dataset.dragBound = "1";
        let isDown = false;
        let startX = 0;
        let startScrollLeft = 0;
        let dragged = false;

        el.addEventListener("mousedown", (e) => {
          if (e.button !== 0) return;
          isDown = true;
          dragged = false;
          startX = e.pageX;
          startScrollLeft = el.scrollLeft;
        });

        globalThis.addEventListener("mousemove", (e) => {
          if (!isDown) return;
          const dx = e.pageX - startX;
          if (Math.abs(dx) > 4) dragged = true;
          if (dragged) el.scrollLeft = startScrollLeft - dx;
        });

        globalThis.addEventListener("mouseup", () => {
          isDown = false;
        });

        el.addEventListener(
          "click",
          (e) => {
            if (dragged) {
              e.preventDefault();
              e.stopPropagation();
              dragged = false;
            }
          },
          true,
        );
      });
    },

    openNewSession() {
      this.viewMode = "new-session";
      this.mobileMenuOpen = false;
    },

    goHome() {
      this.viewMode = "home";
      this.mobileMenuOpen = false;
    },

    async reloadApp() {
      try {
        if ("caches" in globalThis) {
          const keys = await globalThis.caches.keys();
          await Promise.all(keys.map((k) => globalThis.caches.delete(k)));
        }
        await Promise.all([
          fetch("./static/client.js", { cache: "reload" }).catch(() => {}),
          fetch("./static/styles.css", { cache: "reload" }).catch(() => {}),
        ]);
      } catch {
        // ignore
      }
      const url = new URL(globalThis.location.href);
      url.searchParams.set("_reload", String(Date.now()));
      globalThis.location.replace(url.toString());
    },

    closeChat() {
      this.activeSession = null;
      this.showNotesPanel = false;
      this.viewMode = "home";
      this.mobileMenuOpen = false;
    },

    get chatFontSizeClass(): string {
      switch (this.chatFontSize) {
        case "small":
          return "text-xs leading-relaxed";
        case "large":
          return "text-base sm:text-[15px] leading-relaxed";
        case "xlarge":
          return "text-lg sm:text-base leading-relaxed";
        default:
          return "text-[15px] sm:text-sm leading-relaxed";
      }
    },

    setChatFontSize(size: string) {
      this.chatFontSize = size;
      try {
        localStorage.setItem("skaldmate_chat_font_size_v1", size);
      } catch {
        // ignore storage errors
      }
    },

    notify(message: string, level = "success", timeout = 3000) {
      globalThis.dispatchEvent(
        new CustomEvent("showSystemAlert", {
          detail: { message, level, timeout },
        }),
      );
    },

    openHelpModal() {
      this.showHelpModal = true;
    },

    closeHelpModal() {
      this.showHelpModal = false;
    },
  };
  return mergeDescriptors(
    core as unknown as Record<string, unknown>,
    createLocationAndTagMethods(),
  ) as ThisType<SkaldStore>;
}
