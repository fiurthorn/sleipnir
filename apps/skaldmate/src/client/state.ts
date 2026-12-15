/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import {
  allowExtrasToMode,
  type CharacterItem,
  type DatasetEvent,
  loadWorkshopMessages,
  type LocationItem,
  type LocationTreeItem,
  type ModelGroup,
  type ModelOption,
  type SkaldAlpineInstance,
  type SkaldStore,
} from "./types.ts";

export function createInitialState(Alpine: SkaldAlpineInstance): Partial<SkaldStore> {
  return {
    mobileMenuOpen: false,
    sidebarTab: Alpine.$persist("sessions").using(sessionStorage).as("skald_sidebar_tab_v1"),
    viewMode: Alpine.$persist("home").using(sessionStorage).as("skald_view_mode_v1"),
    editorType: Alpine.$persist("").using(sessionStorage).as("skald_editor_type_v1"),
    persistedSessionId: Alpine.$persist("").using(sessionStorage).as("skald_session_id_v1"),
    persistedEditorId: Alpine.$persist("").using(sessionStorage).as("skald_editor_id_v1"),
    error: "",

    textModels: [],
    imageModels: [],
    personas: [],
    characters: [],
    locations: [],
    gameMasters: [],
    scenes: [],
    sessions: [],
    activeSession: null,

    showNotesPanel: false,
    headerHidden: false,
    lastThreadScrollTop: 0,
    headerToggleAt: 0,
    showHelpModal: false,
    showSettingsModal: false,
    chatFontSize: localStorage.getItem("skaldmate_chat_font_size_v1") || "normal",
    ttsVoiceFemale: localStorage.getItem("skaldmate_tts_voice_female_v1") || "",
    ttsVoiceMale: localStorage.getItem("skaldmate_tts_voice_male_v1") || "",
    ttsRate: Number(localStorage.getItem("skaldmate_tts_rate_v1") || "1") || 1,
    ttsEngine: localStorage.getItem("skaldmate_tts_engine_v1") || "browser",
    ttsSupertonicAvailable: false,
    ttsSupertonicVoices: [],
    ttsSupertonicFemale: localStorage.getItem("skaldmate_tts_st_female_v1") || "F1",
    ttsSupertonicMale: localStorage.getItem("skaldmate_tts_st_male_v1") || "M1",
    pronunciationEntries: [],
    pronunciationScope: "global",
    pronunciationStatus: "",
    pronunciationValidation: {},
    ttsStopOnHide: localStorage.getItem("skaldmate_tts_stop_on_hide_v1") === "true",
    ttsPaused: false,
    ttsAudioCtx: null,
    ttsAudioSource: null,
    ttsAudioResolve: null,
    ttsAudioDeviceDirty: false,
    ttsBufferCache: new Map(),
    ttsBufferInflight: new Map(),
    ttsPlaybackActive: false,
    ttsAbortController: null,
    availableVoices: [],
    showCloneModal: false,
    cloneLoading: false,
    exportAudioLoading: false,
    exportAudioPercent: 0,
    exportAudioLabel: "",
    latestAudioExport: null,
    cloneForm: { title: "", includeHistory: true },
    showWorkshop: Alpine.$persist(false).using(sessionStorage).as("skald_show_workshop_v1"),
    workshopWidth: Math.max(300, Math.min(900, Number(localStorage.getItem("skaldmate_workshop_width_v1")) || 384)),
    workshopResizing: false,
    workshopMessages: loadWorkshopMessages(),
    workshopInput: "",
    workshopAttachedImage: null,
    workshopLoading: false,
    workshopModelId: localStorage.getItem("skaldmate_workshop_model_v1") || "",
    showWorkshopPrompt: false,
    workshopDefaultPrompt: "",
    workshopSystemPrompt: (() => {
      try {
        return localStorage.getItem("skaldmate_workshop_prompt_v1");
      } catch {
        return null;
      }
    })(),
    sessionTitleDraft: "",
    sessionGameMasterIdDraft: "chronist",
    sessionModelIdDraft: "",
    sessionImageModelIdDraft: "",
    sessionAllowExtrasDraft: "",
    sessionAllowLocationsDraft: "",
    sessionPromptPreview: "",
    sessionPromptLoading: false,
    editingMessageId: "",
    editingMessageContent: "",
    openMessageMenuId: "",
    speakingMessageId: "",
    speechNextTimer: null,
    storyTimeDraft: "",
    sceneStateDraft: "",
    gmNotesDraft: "",
    newInventoryItem: "",
    compressedSummaryDraft: "",
    creatingSession: false,
    chatInput: "",
    turnLoading: false,
    imageLoading: false,
    pullStartY: 0,
    pullDistance: 0,
    pullSyncing: false,
    freshMessageDelays: {},
    freshMessageTimer: null,
    portraitLoading: false,
    personaPortraitLoading: false,
    locationImageLoading: false,
    locationMapLoading: false,
    locationElaborateLoading: false,
    showLocationMediaModal: false,
    locationMediaTab: "map",

    newSessionForm: {
      title: "",
      locationId: "",
      personaId: "",
      characterIds: [],
      gameMasterId: "chronist",
      modelId: "",
      imageModelId: "",
      allowExtrasMode: "",
      allowLocationsMode: "",
      storyTime: "",
      openingMessage: "",
    },

    charForm: {
      id: "",
      name: "",
      role: "",
      clan: "",
      tags: [],
      inventory: [],
      appearance: "",
      personality: "",
      goals: "",
      speechStyle: "",
      greeting: "",
      exampleDialogue: "",
      relationships: "",
      portraitPrompt: "",
      voiceGender: "",
      ttsVoice: { engine: "", voice: "", speed: 1.0, pitch: 1.0 },
      modelId: "",
      portraitFile: "",
      gallery: [],
    },
    selectedCharTag: "",
    charTagInput: "",
    charInventoryInput: "",
    sceneInventoryInput: "",
    personaForm: {
      id: "",
      name: "",
      role: "",
      appearance: "",
      traits: "",
      background: "",
      voiceGender: "",
      ttsVoice: { engine: "", voice: "", speed: 1.0, pitch: 1.0 },
      portraitFile: "",
      gallery: [],
      isDefault: false,
    },
    locationForm: {
      id: "",
      name: "",
      parentId: "",
      residentIds: [],
      connectedLocationIds: [],
      description: "",
      atmosphere: "",
      details: "",
      openingMessage: "",
      defaultSceneState: "",
      imagePrompt: "",
      imageFile: "",
      mapPrompt: "",
      mapFile: "",
      gallery: [],
    },
    lightboxImage: null,
    gmForm: {
      id: "",
      name: "",
      style: "neutral",
      narrationFrequency: "dann_und_wann",
      systemPrompt: "",
      voiceGender: "",
      ttsVoice: { engine: "", voice: "", speed: 1.0, pitch: 1.0 },
      modelId: "",
      allowExtras: true,
      allowLocations: true,
    },
    sceneForm: {
      id: "",
      title: "",
      locationId: "",
      personaId: "",
      characterIds: [],
      gameMasterId: "chronist",
      modelId: "",
      imageModelId: "",
      allowExtrasMode: "",
      allowLocationsMode: "",
      openingMessage: "",
      storyTime: "",
      sceneState: "",
      inventory: [],
      gmNotes: "",
    },
    sceneStartLoading: false,
    copiedId: "",
  };
}

export function createStateAndNavigationMethods(): ThisType<SkaldStore> {
  return {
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

    get allSessionLocations(): LocationItem[] {
      const sessionLocs = Array.isArray(this.activeSession?.sessionLocations) ? this.activeSession.sessionLocations : [];
      if (sessionLocs.length === 0) return this.locations;
      const seen = new Set(this.locations.map((l) => l.id));
      return [...this.locations, ...sessionLocs.filter((l) => !seen.has(l.id))];
    },

    get activeLocationName(): string {
      const session = this.activeSession;
      if (!session) return "";
      const loc = this.allSessionLocations.find((l) => l.id === session.locationId);
      return loc ? loc.name : session.locationId;
    },

    get headerTitle(): string {
      if (this.viewMode === "chat" && this.activeSession) {
        return this.activeSession.title;
      }
      if (this.viewMode === "editor") {
        const labels: Record<string, string> = {
          character: "Charakter",
          persona: "Meine Persona",
          location: "Ort",
          gamemaster: "Spielleiter",
          scene: "Szene (Vorlage)",
        };
        return labels[this.editorType] || "Editor";
      }
      return "Skaldmate";
    },

    get activeLocation(): LocationItem | null {
      const session = this.activeSession;
      if (!session) return null;
      return this.allSessionLocations.find((l) => l.id === session.locationId) || null;
    },

    get activePersonaName(): string {
      const personaId = this.activeSession?.personaId;
      if (!personaId) return "Keine / Du";
      const p = this.personas.find((x) => x.id === personaId);
      return p ? p.name : personaId;
    },

    get activeGameMasterName(): string {
      const gmId = this.activeSession?.gameMasterId;
      if (!gmId) return "Standard";
      const g = this.gameMasters.find((x) => x.id === gmId);
      return g ? g.name : gmId;
    },

    openLocationMediaModal(preferredTab?: "map" | "image") {
      const loc = this.activeLocation;
      if (!loc || (!loc.mapFile && !loc.imageFile)) return;
      if (preferredTab === "map" && loc.mapFile) {
        this.locationMediaTab = "map";
      } else if (preferredTab === "image" && loc.imageFile) {
        this.locationMediaTab = "image";
      } else {
        this.locationMediaTab = loc.mapFile ? "map" : "image";
      }
      this.showLocationMediaModal = true;
    },

    closeLocationMediaModal() {
      this.showLocationMediaModal = false;
    },

    get activeCast(): CharacterItem[] {
      if (!this.activeSession) return [];
      const ids = this.activeSession.characterIds || [];
      const globalCast = this.characters.filter((c) => ids.includes(c.id));
      const sessionCast = (this.activeSession.sessionCharacters || []).filter((c) => !c.locationId);
      return [...globalCast, ...sessionCast];
    },

    get activeResidents(): CharacterItem[] {
      if (!this.activeSession) return [];
      const locId = this.activeSession.locationId;
      const loc = this.allSessionLocations.find((l) => l.id === locId);
      const partyIds = new Set(this.activeSession.characterIds || []);
      const residentIds = loc?.residentIds;
      const globalResidents = Array.isArray(residentIds) ? this.characters.filter((c) => residentIds.includes(c.id) && !partyIds.has(c.id)) : [];
      const sessionResidents = (this.activeSession.sessionCharacters || []).filter((c) => c.locationId === locId);
      return [...globalResidents, ...sessionResidents];
    },

    buildLocationTree(list: LocationItem[]): LocationTreeItem[] {
      const byParent = new Map<string, LocationItem[]>();
      const ids = new Set(list.map((l) => l.id));
      for (const l of list) {
        const key = l.parentId && ids.has(l.parentId) ? l.parentId : "";
        let bucket = byParent.get(key);
        if (!bucket) {
          bucket = [];
          byParent.set(key, bucket);
        }
        bucket.push(l);
      }
      const result: LocationTreeItem[] = [];
      const visited = new Set<string>();
      const walk = (parentId: string, depth: number) => {
        for (const item of byParent.get(parentId) || []) {
          if (visited.has(item.id)) continue;
          visited.add(item.id);
          result.push({ ...item, depth });
          walk(item.id, depth + 1);
        }
      };
      walk("", 0);
      return result;
    },

    get locationTree(): LocationTreeItem[] {
      return this.buildLocationTree(this.locations);
    },

    get sessionLocationTree(): LocationTreeItem[] {
      return this.buildLocationTree(this.allSessionLocations);
    },

    get availableCharacterTags(): { tag: string; count: number }[] {
      const counts = new Map<string, number>();
      for (const c of this.characters) {
        if (!Array.isArray(c.tags)) continue;
        for (const raw of c.tags) {
          const tag = String(raw || "").trim();
          if (!tag) continue;
          counts.set(tag, (counts.get(tag) || 0) + 1);
        }
      }
      return Array.from(counts.entries())
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => a.tag.localeCompare(b.tag));
    },

    get filteredCharacters(): CharacterItem[] {
      if (!this.selectedCharTag) return this.characters;
      return this.characters.filter((c) => Array.isArray(c.tags) && c.tags.includes(this.selectedCharTag));
    },

    get suggestedCharTags(): { tag: string; count: number }[] {
      const current = new Set(Array.isArray(this.charForm.tags) ? this.charForm.tags : []);
      return this.availableCharacterTags.filter((item) => !current.has(item.tag));
    },

    isNsfwCharTag(tag: string): boolean {
      return String(tag || "").trim().toLowerCase() === "nsfw";
    },

    toggleCharTagFilter(tag: string) {
      this.selectedCharTag = this.selectedCharTag === tag ? "" : tag;
    },

    clearCharTagFilter() {
      this.selectedCharTag = "";
    },

    addCharTag(rawTag: string) {
      const parts = String(rawTag || "").split(",").map((s) => s.trim()).filter(Boolean);
      if (parts.length === 0) return;
      const current = Array.isArray(this.charForm.tags) ? [...this.charForm.tags] : [];
      for (const tag of parts) {
        if (!current.includes(tag)) current.push(tag);
      }
      this.charForm.tags = current;
    },

    addCharTagFromInput() {
      this.addCharTag(this.charTagInput);
      this.charTagInput = "";
    },

    handleCharTagKeydown(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === ",") {
        event.preventDefault();
        this.addCharTagFromInput();
      }
    },

    removeCharTag(tag: string) {
      const current = Array.isArray(this.charForm.tags) ? this.charForm.tags : [];
      this.charForm.tags = current.filter((t) => t !== tag);
    },

    mergeInventoryItems(existing: string[] | undefined, rawInput: string): string[] {
      const parts = String(rawInput || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 0) return Array.isArray(existing) ? existing : [];
      const next = Array.isArray(existing) ? [...existing] : [];
      for (const item of parts) {
        if (!next.some((x) => x.toLowerCase() === item.toLowerCase())) {
          next.push(item);
        }
      }
      return next;
    },

    addCharInventoryFromInput() {
      this.charForm.inventory = this.mergeInventoryItems(this.charForm.inventory, this.charInventoryInput);
      this.charInventoryInput = "";
    },

    handleCharInventoryKeydown(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === ",") {
        event.preventDefault();
        this.addCharInventoryFromInput();
      }
    },

    removeCharInventory(item: string) {
      const current = Array.isArray(this.charForm.inventory) ? this.charForm.inventory : [];
      this.charForm.inventory = current.filter((x) => x !== item);
    },

    addSceneInventoryFromInput() {
      this.sceneForm.inventory = this.mergeInventoryItems(this.sceneForm.inventory, this.sceneInventoryInput);
      this.sceneInventoryInput = "";
    },

    handleSceneInventoryKeydown(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === ",") {
        event.preventDefault();
        this.addSceneInventoryFromInput();
      }
    },

    removeSceneInventory(item: string) {
      const current = Array.isArray(this.sceneForm.inventory) ? this.sceneForm.inventory : [];
      this.sceneForm.inventory = current.filter((x) => x !== item);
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
}
