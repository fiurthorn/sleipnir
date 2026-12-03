/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

const WORKSHOP_STORAGE_KEY = "skaldmate_workshop_messages_v1";

function loadWorkshopMessages() {
  try {
    const raw = localStorage.getItem(WORKSHOP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m) => m && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
    );
  } catch {
    return [];
  }
}

function allowExtrasToMode(val) {
  if (val === true) return "true";
  if (val === false) return "false";
  return "";
}

function modeToAllowExtras(mode) {
  if (mode === "true") return true;
  if (mode === "false") return false;
  return null;
}

document.addEventListener("alpine:init", () => {
  Alpine.data("skaldmate", () => ({
    mobileMenuOpen: false,
    sidebarTab: Alpine.$persist("sessions").using(sessionStorage).as("skald_sidebar_tab_v1"), // "sessions" | "characters" | "personas" | "locations" | "gamemasters"
    viewMode: Alpine.$persist("home").using(sessionStorage).as("skald_view_mode_v1"), // "home" | "new-session" | "chat" | "editor"
    editorType: Alpine.$persist("").using(sessionStorage).as("skald_editor_type_v1"),
    persistedSessionId: Alpine.$persist("").using(sessionStorage).as("skald_session_id_v1"),
    persistedEditorId: Alpine.$persist("").using(sessionStorage).as("skald_editor_id_v1"),

    textModels: [],
    imageModels: [],

    groupModelsByProvider(models) {
      const groups = new Map();
      for (const m of models || []) {
        const key = m.provider || "default";
        if (!groups.has(key)) {
          groups.set(key, { id: key, label: m.providerName || key, models: [] });
        }
        groups.get(key).models.push(m);
      }
      return Array.from(groups.values());
    },

    get textModelGroups() {
      return this.groupModelsByProvider(this.textModels);
    },

    get imageModelGroups() {
      return this.groupModelsByProvider(this.imageModels);
    },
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
    ttsPiperAvailable: false,
    ttsPiperVoices: [],
    ttsPiperFemale: localStorage.getItem("skaldmate_tts_piper_female_v1") || "de_DE-thorsten-medium",
    ttsPiperMale: localStorage.getItem("skaldmate_tts_piper_male_v1") || "de_DE-thorsten-medium",
    pronunciationEntries: [],
    pronunciationScope: "global",
    pronunciationStatus: "",
    pronunciationValidation: {},
    ttsPrefetch: localStorage.getItem("skaldmate_tts_prefetch_v1") !== "false",
    ttsStopOnHide: localStorage.getItem("skaldmate_tts_stop_on_hide_v1") === "true",
    ttsPaused: false,
    ttsAudioCtx: null,
    ttsAudioSource: null,
    ttsAudioResolve: null,
    ttsAudioDeviceDirty: false,
    ttsBufferCache: new Map(),
    ttsBufferInflight: new Map(),
    ttsPrefetchQueueRunning: false,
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
    sessionModelIdDraft: "",
    sessionImageModelIdDraft: "",
    sessionAllowExtrasDraft: "",
    sessionPromptPreview: "",
    sessionPromptLoading: false,
    editingMessageId: "",
    editingMessageContent: "",
    speakingMessageId: "",
    speechNextTimer: null,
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
      openingMessage: "",
    },

    charForm: {
      id: "",
      name: "",
      role: "",
      clan: "",
      tags: [],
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
    },
    selectedCharTag: "",
    charTagInput: "",
    charInventoryInput: "",
    sceneInventoryInput: "",
    personaForm: { id: "", name: "", role: "", appearance: "", traits: "", background: "", voiceGender: "", ttsVoice: { engine: "", voice: "", speed: 1.0, pitch: 1.0 }, portraitFile: "", isDefault: false },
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
    },
    gmForm: { id: "", name: "", style: "neutral", narrationFrequency: "dann_und_wann", systemPrompt: "", voiceGender: "", ttsVoice: { engine: "", voice: "", speed: 1.0, pitch: 1.0 }, modelId: "" },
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
      openingMessage: "",
      sceneState: "",
      gmNotes: "",
    },
    sceneStartLoading: false,
    copiedId: "",

    async copyEntityId(id) {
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
      this.refreshSupertonicStatus();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.addEventListener("voiceschanged", () => this.refreshTtsVoices());
      }
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", () => {
          if (document.hidden && this.ttsStopOnHide) this.stopSpeaking();
        });
      }
      if (typeof window !== "undefined") {
        window.addEventListener("pagehide", () => {
          if (this.ttsStopOnHide) this.stopSpeaking();
        });
      }
      if (typeof navigator !== "undefined" && navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
        navigator.mediaDevices.addEventListener("devicechange", () => {
          this.ttsAudioDeviceDirty = true;
        });
      }
      await this.loadAll();
      this.restorePersistedState();
      this.$watch("activeSession", (s) => {
        this.persistedSessionId = s?.id || "";
      });
      this.$watch("charForm.id", (id) => {
        if (this.editorType === "character") this.persistedEditorId = id || "";
      });
      this.$watch("personaForm.id", (id) => {
        if (this.editorType === "persona") this.persistedEditorId = id || "";
      });
      this.$watch("locationForm.id", (id) => {
        if (this.editorType === "location") this.persistedEditorId = id || "";
      });
      this.$watch("gmForm.id", (id) => {
        if (this.editorType === "gamemaster") this.persistedEditorId = id || "";
      });
      this.$watch("sceneForm.id", (id) => {
        if (this.editorType === "scene") this.persistedEditorId = id || "";
      });
    },

    restorePersistedState() {
      const targetSession = this.persistedSessionId
        ? (this.sessions.find((s) => s.id === this.persistedSessionId) || null)
        : null;

      if (targetSession) {
        this.activeSession = targetSession;
        this.sessionTitleDraft = targetSession.title || "";
        this.sessionModelIdDraft = targetSession.modelId || "";
        this.sessionImageModelIdDraft = targetSession.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(targetSession.allowExtras);
        this.sceneStateDraft = targetSession.sceneState || "";
        this.gmNotesDraft = targetSession.gmNotes || "";
        this.compressedSummaryDraft = targetSession.compressedSummary || "";
      } else {
        this.activeSession = null;
      }

      if (this.viewMode === "editor" && this.editorType) {
        const id = this.persistedEditorId;
        const fakeEvent = (entityId) => ({ currentTarget: { dataset: { id: entityId } } });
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
        const cfg = await cfgRes.json();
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
        this.personas = (await pRes.json()).items || [];
        if (!this.newSessionForm.personaId) {
          const def = this.personas.find((p) => p.isDefault);
          if (def) this.newSessionForm.personaId = def.id;
        }
      }
      if (cRes.ok) this.characters = (await cRes.json()).items || [];
      if (lRes.ok) {
        this.locations = (await lRes.json()).items || [];
        if (!this.newSessionForm.locationId && this.locations.length > 0) {
          this.newSessionForm.locationId = this.locations[0].id;
        }
      }
      if (gRes.ok) {
        this.gameMasters = (await gRes.json()).items || [];
        if (this.gameMasters.length > 0 && !this.gameMasters.some((g) => g.id === this.newSessionForm.gameMasterId)) {
          this.newSessionForm.gameMasterId = this.gameMasters[0].id;
        }
      }
      if (scRes.ok) this.scenes = (await scRes.json()).items || [];
      if (sRes.ok) this.sessions = (await sRes.json()).items || [];
    },

    openMobileMenu() { this.mobileMenuOpen = true; },
    closeMobileMenu() { this.mobileMenuOpen = false; },
    setTabSessions() { this.sidebarTab = "sessions"; },
    setTabScenes() { this.sidebarTab = "scenes"; },
    setTabCharacters() { this.sidebarTab = "characters"; },
    setTabPersonas() { this.sidebarTab = "personas"; },
    setTabLocations() { this.sidebarTab = "locations"; },
    setTabGameMasters() { this.sidebarTab = "gamemasters"; },
    scrollSidebarTabs(direction) {
      const el = document.getElementById("skald-sidebar-tabs");
      if (el) el.scrollBy({ left: direction * 140, behavior: "smooth" });
    },
    scrollSidebarTabsWheel(event) {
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

        el.addEventListener("click", (e) => {
          if (dragged) {
            e.preventDefault();
            e.stopPropagation();
            dragged = false;
          }
        }, true);
      });
    },

    get allSessionLocations() {
      const sessionLocs = (this.activeSession && Array.isArray(this.activeSession.sessionLocations))
        ? this.activeSession.sessionLocations
        : [];
      if (sessionLocs.length === 0) return this.locations;
      const seen = new Set(this.locations.map((l) => l.id));
      return [...this.locations, ...sessionLocs.filter((l) => !seen.has(l.id))];
    },

    get activeLocationName() {
      if (!this.activeSession) return "";
      const loc = this.allSessionLocations.find((l) => l.id === this.activeSession.locationId);
      return loc ? loc.name : this.activeSession.locationId;
    },
    get headerTitle() {
      if (this.viewMode === "chat" && this.activeSession) {
        return this.activeSession.title;
      }
      if (this.viewMode === "editor") {
        const labels = {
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

    get activeLocation() {
      if (!this.activeSession) return null;
      return this.allSessionLocations.find((l) => l.id === this.activeSession.locationId) || null;
    },

    get activePersonaName() {
      if (!this.activeSession?.personaId) return "Keine / Du";
      const p = this.personas.find((x) => x.id === this.activeSession.personaId);
      return p ? p.name : this.activeSession.personaId;
    },

    get activeGameMasterName() {
      if (!this.activeSession?.gameMasterId) return "Standard";
      const g = this.gameMasters.find((x) => x.id === this.activeSession.gameMasterId);
      return g ? g.name : this.activeSession.gameMasterId;
    },

    openLocationMediaModal(preferredTab) {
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

    get activeCast() {
      if (!this.activeSession) return [];
      const ids = this.activeSession.characterIds || [];
      const globalCast = this.characters.filter((c) => ids.includes(c.id));
      const sessionCast = (this.activeSession.sessionCharacters || []).filter((c) => !c.locationId);
      return [...globalCast, ...sessionCast];
    },

    get activeResidents() {
      if (!this.activeSession) return [];
      const locId = this.activeSession.locationId;
      const loc = this.allSessionLocations.find((l) => l.id === locId);
      const partyIds = new Set(this.activeSession.characterIds || []);
      const globalResidents = loc && Array.isArray(loc.residentIds)
        ? this.characters.filter((c) => loc.residentIds.includes(c.id) && !partyIds.has(c.id))
        : [];
      const sessionResidents = (this.activeSession.sessionCharacters || []).filter((c) => c.locationId === locId);
      return [...globalResidents, ...sessionResidents];
    },

    buildLocationTree(list) {
      const byParent = new Map();
      const ids = new Set(list.map((l) => l.id));
      for (const l of list) {
        const key = l.parentId && ids.has(l.parentId) ? l.parentId : "";
        if (!byParent.has(key)) byParent.set(key, []);
        byParent.get(key).push(l);
      }
      const result = [];
      const visited = new Set();
      const walk = (parentId, depth) => {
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

    get locationTree() {
      return this.buildLocationTree(this.locations);
    },

    get sessionLocationTree() {
      return this.buildLocationTree(this.allSessionLocations);
    },

    get availableCharacterTags() {
      const counts = new Map();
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

    get filteredCharacters() {
      if (!this.selectedCharTag) return this.characters;
      return this.characters.filter((c) => Array.isArray(c.tags) && c.tags.includes(this.selectedCharTag));
    },

    get suggestedCharTags() {
      const current = new Set(Array.isArray(this.charForm.tags) ? this.charForm.tags : []);
      return this.availableCharacterTags.filter((item) => !current.has(item.tag));
    },

    isNsfwCharTag(tag) {
      return String(tag || "").trim().toLowerCase() === "nsfw";
    },

    toggleCharTagFilter(tag) {
      this.selectedCharTag = this.selectedCharTag === tag ? "" : tag;
    },

    clearCharTagFilter() {
      this.selectedCharTag = "";
    },

    addCharTag(rawTag) {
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

    handleCharTagKeydown(event) {
      if (event.key === "Enter" || event.key === ",") {
        event.preventDefault();
        this.addCharTagFromInput();
      }
    },

    removeCharTag(tag) {
      const current = Array.isArray(this.charForm.tags) ? this.charForm.tags : [];
      this.charForm.tags = current.filter((t) => t !== tag);
    },

    mergeInventoryItems(existing, rawInput) {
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

    handleCharInventoryKeydown(event) {
      if (event.key === "Enter" || event.key === ",") {
        event.preventDefault();
        this.addCharInventoryFromInput();
      }
    },

    removeCharInventory(item) {
      const current = Array.isArray(this.charForm.inventory) ? this.charForm.inventory : [];
      this.charForm.inventory = current.filter((x) => x !== item);
    },

    addSceneInventoryFromInput() {
      this.sceneForm.inventory = this.mergeInventoryItems(this.sceneForm.inventory, this.sceneInventoryInput);
      this.sceneInventoryInput = "";
    },

    handleSceneInventoryKeydown(event) {
      if (event.key === "Enter" || event.key === ",") {
        event.preventDefault();
        this.addSceneInventoryFromInput();
      }
    },

    removeSceneInventory(item) {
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

    isCharSelectedForNew(id) {
      return this.newSessionForm.characterIds.includes(id);
    },

    toggleNewSessionChar(event) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id) return;
      if (this.newSessionForm.characterIds.includes(id)) {
        this.newSessionForm.characterIds = this.newSessionForm.characterIds.filter((x) => x !== id);
      } else {
        this.newSessionForm.characterIds = [...this.newSessionForm.characterIds, id];
      }
    },

    async createSession(event) {
      event?.preventDefault?.();
      if (this.creatingSession) return;
      this.creatingSession = true;
      try {
        const { allowExtrasMode, ...sessionPayload } = this.newSessionForm;
        const res = await fetch("./api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...sessionPayload,
            allowExtras: modeToAllowExtras(allowExtrasMode),
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          alert(errData.error || "Aktion fehlgeschlagen.");
          return;
        }
        const data = await res.json();
        this.sessions = [data.item, ...this.sessions];
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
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

    selectSession(event) {
      const id = event?.currentTarget?.dataset?.id;
      const found = this.sessions.find((s) => s.id === id);
      if (!found) return;
      this.activeSession = found;
      this.sessionTitleDraft = found.title || "";
      this.sessionModelIdDraft = found.modelId || "";
      this.sessionImageModelIdDraft = found.imageModelId || "";
      this.sessionAllowExtrasDraft = allowExtrasToMode(found.allowExtras);
      this.sessionPromptPreview = "";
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

    async submitCloneSession(event) {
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
          const errData = await res.json().catch(() => ({}));
          alert(errData.error || "Aktion fehlgeschlagen.");
          return;
        }
        const data = await res.json();
        this.sessions = [data.item, ...this.sessions];
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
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

    get chatFontSizeClass() {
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

    isLocalTtsEngine() {
      return this.ttsEngine === "supertonic" || this.ttsEngine === "piper";
    },

    isActiveLocalTtsAvailable() {
      if (this.ttsEngine === "piper") return this.ttsPiperAvailable;
      if (this.ttsEngine === "supertonic") return this.ttsSupertonicAvailable;
      return false;
    },

    openSettingsModal() {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      this.refreshTtsVoices();
      this.loadPronunciationEntries();
      this.refreshSupertonicStatus().then(() => {
        if (this.isLocalTtsEngine() && this.isActiveLocalTtsAvailable() && this.ttsPrefetch) {
          this.prefetchSampleVoices();
        }
      });
      this.showSettingsModal = true;
    },

    setTtsPrefetch(enabled) {
      this.ttsPrefetch = Boolean(enabled);
      try {
        localStorage.setItem("skaldmate_tts_prefetch_v1", String(this.ttsPrefetch));
      } catch {
        // ignore storage errors
      }
    },

    setTtsStopOnHide(enabled) {
      this.ttsStopOnHide = Boolean(enabled);
      try {
        localStorage.setItem("skaldmate_tts_stop_on_hide_v1", String(this.ttsStopOnHide));
      } catch {
        // ignore storage errors
      }
    },

    async refreshSupertonicStatus() {
      try {
        const res = await fetch("./api/tts/status");
        if (!res.ok) return;
        const data = await res.json();
        const st = data.engines?.supertonic;
        const pi = data.engines?.piper;
        this.ttsSupertonicAvailable = Boolean(st ? st.available : data.available);
        this.ttsSupertonicVoices = Array.isArray(st?.voices) ? st.voices : (Array.isArray(data.voices) ? data.voices : []);
        this.ttsPiperAvailable = Boolean(pi?.available);
        this.ttsPiperVoices = Array.isArray(pi?.voices) ? pi.voices : [];
        if (this.ttsPiperVoices.length > 0) {
          const validIds = new Set(this.ttsPiperVoices.map((v) => v.id));
          if (!validIds.has(this.ttsPiperFemale)) this.ttsPiperFemale = this.ttsPiperVoices[0].id;
          if (!validIds.has(this.ttsPiperMale)) this.ttsPiperMale = this.ttsPiperVoices[0].id;
        }
      } catch {
        this.ttsSupertonicAvailable = false;
        this.ttsPiperAvailable = false;
      }
    },

    setTtsEngine(engine) {
      this.ttsEngine = engine === "supertonic" || engine === "piper" ? engine : "browser";
      try {
        localStorage.setItem("skaldmate_tts_engine_v1", this.ttsEngine);
      } catch {
        // ignore storage errors
      }
    },

    setPiperVoice(gender, voiceId) {
      const fallback = this.ttsPiperVoices[0]?.id || "de_DE-thorsten-medium";
      const val = String(voiceId || fallback);
      const key = gender === "female" ? "skaldmate_tts_piper_female_v1" : "skaldmate_tts_piper_male_v1";
      if (gender === "female") this.ttsPiperFemale = val;
      else this.ttsPiperMale = val;
      try {
        localStorage.setItem(key, val);
      } catch {
        // ignore storage errors
      }
    },

    async loadPronunciationEntries() {
      try {
        const scopeId = this.activeSession?.id ? `?scopeId=${encodeURIComponent(this.activeSession.id)}` : "";
        const res = await fetch(`./api/tts/pronunciation${scopeId}`);
        if (!res.ok) return;
        const data = await res.json();
        const all = Array.isArray(data.entries) ? data.entries : [];
        this.pronunciationEntries = all.filter((e) =>
          this.pronunciationScope === "session" ? e.scope === "session" : e.scope !== "session"
        );
      } catch {
        // ignore
      }
    },

    addPronunciationEntry() {
      const id = `lex-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      this.pronunciationEntries.unshift({
        id,
        term: "",
        language: "de",
        ipa: "",
        respelling: "",
        caseSensitive: false,
        scope: this.pronunciationScope,
        scopeId: this.pronunciationScope === "session" ? (this.activeSession?.id || undefined) : undefined,
      });
    },

    removePronunciationEntry(id) {
      this.pronunciationEntries = this.pronunciationEntries.filter((e) => e.id !== id);
    },

    async savePronunciationEntries() {
      const scope = this.pronunciationScope === "session" && this.activeSession?.id ? "session" : "global";
      const cleanEntries = this.pronunciationEntries
        .filter((e) => String(e.term || "").trim().length > 0)
        .map((e) => ({
          ...e,
          term: String(e.term).trim(),
          language: String(e.language || "de").trim(),
          ipa: String(e.ipa || "").trim(),
          respelling: String(e.respelling || "").trim(),
          caseSensitive: Boolean(e.caseSensitive),
          scope,
          scopeId: scope === "session" ? this.activeSession?.id : undefined,
        }));
      try {
        const res = await fetch("./api/tts/pronunciation", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope,
            scopeId: scope === "session" ? this.activeSession?.id : undefined,
            entries: cleanEntries,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          this.pronunciationStatus = err.error || "Speichern fehlgeschlagen";
          return;
        }
        const data = await res.json();
        this.pronunciationEntries = Array.isArray(data.entries) ? data.entries : cleanEntries;
        this.pronunciationStatus = "";
        this.closeSettingsModal();
      } catch {
        this.pronunciationStatus = "Netzwerkfehler";
      }
    },

    async lookupPronunciationIpa(entry) {
      const term = String(entry?.term || "").trim();
      if (!term) return;
      this.pronunciationStatus = `Suche IPA für „${term}“…`;
      try {
        const lang = encodeURIComponent(entry.language || "de");
        const res = await fetch(`./api/tts/ipa-lookup?term=${encodeURIComponent(term)}&language=${lang}`);
        const data = await res.json().catch(() => ({}));
        if (data?.ipa) {
          entry.ipa = data.ipa;
          this.pronunciationStatus = `IPA gefunden: ${data.ipa}`;
          await this.validatePronunciationEntry(entry);
        } else {
          this.pronunciationStatus = `Kein Wiktionary-IPA für „${term}“ gefunden`;
        }
      } catch {
        this.pronunciationStatus = "IPA-Lookup fehlgeschlagen";
      }
    },

    async validatePronunciationEntry(entry) {
      const ipa = String(entry?.ipa || "").trim();
      if (!ipa) {
        delete this.pronunciationValidation[entry.id];
        return;
      }
      try {
        const voice = this.ttsPiperMale || this.ttsPiperFemale || "de_DE-thorsten-medium";
        const res = await fetch("./api/tts/pronunciation/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ipa, voice }),
        });
        if (!res.ok) return;
        const data = await res.json();
        this.pronunciationValidation = {
          ...this.pronunciationValidation,
          [entry.id]: data,
        };
      } catch {
        // ignore validation error
      }
    },

    async previewPronunciationEntry(entry) {
      const term = String(entry?.term || "").trim();
      if (!term) return;
      const engine = this.isLocalTtsEngine()
        ? this.ttsEngine
        : (this.ttsPiperAvailable ? "piper" : "supertonic");
      const voice = engine === "piper"
        ? (this.ttsPiperMale || this.ttsPiperFemale || "de_DE-thorsten-medium")
        : (this.ttsSupertonicMale || "M1");
      const cleanIpa = String(entry.ipa || "").replace(/^\[+|\]+$/g, "").trim();
      const sampleText = engine === "piper" && cleanIpa
        ? `Aussprachetest: [[ ${cleanIpa} ]].`
        : `Aussprachetest: ${entry.respelling || term}.`;
      const ctx = this.unlockTtsAudioContext();
      if (!ctx) return;
      try {
        const buf = await this.fetchLocalTtsRawBytes(engine, sampleText, voice, 1.0, false);
        const audioBuffer = await ctx.decodeAudioData(buf.slice(0));
        if (ctx.state === "suspended") await ctx.resume().catch(() => {});
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);
        source.start(0);
      } catch (err) {
        this.pronunciationStatus = err instanceof Error ? err.message : "Vorhören fehlgeschlagen";
      }
    },

    setSupertonicVoice(gender, voiceId) {
      const val = String(voiceId || (gender === "female" ? "F1" : "M1"));
      const key = gender === "female" ? "skaldmate_tts_st_female_v1" : "skaldmate_tts_st_male_v1";
      if (gender === "female") this.ttsSupertonicFemale = val;
      else this.ttsSupertonicMale = val;
      try {
        localStorage.setItem(key, val);
      } catch {
        // ignore storage errors
      }
    },

    closeSettingsModal() {
      this.showSettingsModal = false;
    },

    refreshTtsVoices() {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const list = window.speechSynthesis.getVoices() || [];
      this.availableVoices = [...list]
        .sort((a, b) => {
          const aDe = a.lang?.toLowerCase().startsWith("de") ? 0 : 1;
          const bDe = b.lang?.toLowerCase().startsWith("de") ? 0 : 1;
          if (aDe !== bDe) return aDe - bDe;
          return (a.name || "").localeCompare(b.name || "");
        })
        .map((v) => ({
          uri: v.voiceURI || v.name,
          name: v.name,
          lang: v.lang || "",
        }));
    },

    setTtsVoice(gender, voiceUri) {
      const val = String(voiceUri || "");
      const key = gender === "female" ? "skaldmate_tts_voice_female_v1" : "skaldmate_tts_voice_male_v1";
      if (gender === "female") this.ttsVoiceFemale = val;
      else this.ttsVoiceMale = val;
      try {
        localStorage.setItem(key, val);
      } catch {
        // ignore storage errors
      }
    },

    setTtsRate(rate) {
      const clamped = Math.max(0.75, Math.min(1.4, Number(rate) || 1));
      this.ttsRate = clamped;
      try {
        localStorage.setItem("skaldmate_tts_rate_v1", String(clamped));
      } catch {
        // ignore storage errors
      }
    },

    setChatFontSize(size) {
      this.chatFontSize = size;
      try {
        localStorage.setItem("skaldmate_chat_font_size_v1", size);
      } catch {
        // ignore storage errors
      }
    },

    getChatScrollContainer() {
      return document.getElementById("skald-thread");
    },

    onThreadScroll(event) {
      if (this.viewMode !== "chat" || this.showNotesPanel || this.speakingMessageId) {
        this.headerHidden = false;
        return;
      }
      const el = event?.target;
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

    scrollToMessageStart(messageId) {
      this.$nextTick(() => {
        const container = this.getChatScrollContainer();
        if (!container) return;
        const target = messageId
          ? container.querySelector(`[data-msg-id="${CSS.escape(messageId)}"]`)
          : null;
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

    markFreshMessages(addedMessages) {
      if (this.freshMessageTimer) {
        clearTimeout(this.freshMessageTimer);
        this.freshMessageTimer = null;
      }
      const delays = {};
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
      this.prefetchSupertonicMessages(addedMessages);
    },

    isFreshMessage(messageId) {
      return Object.prototype.hasOwnProperty.call(this.freshMessageDelays, messageId);
    },

    freshMessageStyle(messageId) {
      if (!this.isFreshMessage(messageId)) return "";
      const delay = this.freshMessageDelays[messageId] || 0;
      return `animation-delay: ${delay}ms`;
    },

    resizeTextarea(el) {
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    },

    shouldSubmitOnEnter(event) {
      if (event.key !== "Enter" || event.shiftKey) return false;
      const isMobileTouch = typeof window !== "undefined" && (
        (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) ||
        (navigator.maxTouchPoints > 0 && window.innerWidth < 768)
      );
      return !(isMobileTouch && !event.ctrlKey && !event.metaKey);
    },

    autoResizeChatInput(event) {
      this.resizeTextarea(event?.target || document.getElementById("skald-chat-input"));
    },

    handleChatKeydown(event) {
      if (!this.shouldSubmitOnEnter(event)) return;
      event.preventDefault();
      this.sendTurn();
    },

    autoResizeWorkshopInput(event) {
      this.resizeTextarea(event?.target || document.getElementById("skald-workshop-input"));
    },

    handleWorkshopKeydown(event) {
      if (!this.shouldSubmitOnEnter(event)) return;
      event.preventDefault();
      this.sendWorkshop();
    },

    startEditMessage(msg) {
      if (!msg?.id) return;
      this.editingMessageId = msg.id;
      this.editingMessageContent = msg.content || "";
    },

    resolveMessageVoiceGender(msg) {
      if (!msg) return "";
      if (msg.kind === "user") {
        const persona = this.personas.find((p) => p.id === this.activeSession?.personaId);
        return persona?.voiceGender || "";
      }
      if (msg.kind === "narrator") {
        const gm = this.gameMasters.find((g) => g.id === (msg.speakerId || this.activeSession?.gameMasterId));
        return gm?.voiceGender || "";
      }
      if (msg.kind === "character") {
        const allChars = [
          ...this.characters,
          ...((this.activeSession && Array.isArray(this.activeSession.sessionCharacters)) ? this.activeSession.sessionCharacters : []),
        ];
        const char = allChars.find((c) => c.id === msg.speakerId);
        return char?.voiceGender || "";
      }
      return "";
    },

    pickGermanVoice(voices, gender) {
      const all = voices || [];
      const preferredUri = gender === "female" ? this.ttsVoiceFemale : gender === "male" ? this.ttsVoiceMale : "";
      if (preferredUri) {
        const manual = all.find((v) => (v.voiceURI || v.name) === preferredUri || v.name === preferredUri);
        if (manual) return { voice: manual, matchedGender: true };
      }

      const deVoices = all.filter((v) => v.lang && v.lang.toLowerCase().startsWith("de"));
      if (deVoices.length === 0) return { voice: null, matchedGender: false };
      if (gender === "female") {
        const match = deVoices.find((v) =>
          /anna|helena|petra|katja|hedda|marlene|vicki|claire|gisela|sabine|lisa|female|frau|weiblich|deg|deb|dea/i.test(
            `${v.name} ${v.voiceURI}`,
          )
        );
        if (match) return { voice: match, matchedGender: true };
        return { voice: deVoices[0], matchedGender: false };
      }
      if (gender === "male") {
        const match = deVoices.find((v) =>
          /markus|martin|yannick|stefan|conrad|hans|daniel|frank|klaus|male|mann|männlich|ded|def/i.test(
            `${v.name} ${v.voiceURI}`,
          )
        );
        if (match) return { voice: match, matchedGender: true };
        return { voice: deVoices[1] || deVoices[0], matchedGender: deVoices.length > 1 };
      }
      return { voice: deVoices[0], matchedGender: true };
    },

    stopSpeaking() {
      if (this.ttsAbortController) {
        try {
          this.ttsAbortController.abort();
        } catch {
          // ignore
        }
        this.ttsAbortController = null;
      }
      if (this.speechNextTimer) {
        clearTimeout(this.speechNextTimer);
        this.speechNextTimer = null;
      }
      if (this.ttsAudioSource) {
        try {
          this.ttsAudioSource.onended = null;
          this.ttsAudioSource.stop();
          this.ttsAudioSource.disconnect();
        } catch {
          // ignore
        }
        this.ttsAudioSource = null;
      }
      if (this.ttsAudioResolve) {
        try {
          this.ttsAudioResolve();
        } catch {
          // ignore
        }
        this.ttsAudioResolve = null;
      }
      if (this.ttsAudioCtx) {
        try {
          this.ttsAudioCtx.close().catch(() => {});
        } catch {
          // ignore
        }
        this.ttsAudioCtx = null;
      }
      this.ttsAudioDeviceDirty = false;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      this.ttsPaused = false;
      this.ttsPlaybackActive = false;
      this.speakingMessageId = "";
    },

    async togglePauseSpeaking() {
      if (!this.speakingMessageId) return;
      if (this.ttsAudioCtx) {
        if (this.ttsPaused) {
          this.ttsPaused = false;
          await this.ttsAudioCtx.resume().catch(() => {});
        } else {
          this.ttsPaused = true;
          await this.ttsAudioCtx.suspend().catch(() => {});
        }
        return;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        if (this.ttsPaused) {
          this.ttsPaused = false;
          window.speechSynthesis.resume();
        } else {
          this.ttsPaused = true;
          window.speechSynthesis.pause();
        }
      }
    },

    isSceneStateMessage(msg) {
      return msg?.kind === "narrator" && String(msg.content || "").trimStart().startsWith("Szenenzustand:");
    },

    isSpeakableMessage(msg) {
      return Boolean(
        msg &&
          msg.kind !== "image" &&
          !this.isSceneStateMessage(msg) &&
          String(msg.content || "").trim(),
      );
    },

    findNextSpeakableMessage(afterMsgId) {
      const msgs = this.activeSession?.messages || [];
      const idx = msgs.findIndex((m) => m.id === afterMsgId);
      if (idx === -1) return null;
      for (let i = idx + 1; i < msgs.length; i++) {
        const candidate = msgs[i];
        if (this.isSpeakableMessage(candidate)) {
          return candidate;
        }
      }
      return null;
    },

    toggleSpeakMessage(msg) {
      if (!msg?.id) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        alert("Sprachausgabe (Web Speech API) wird von diesem Browser nicht unterstützt.");
        return;
      }
      if (this.speakingMessageId === msg.id) {
        this.stopSpeaking();
        return;
      }
      this.speakMessage(msg);
    },

    unlockTtsAudioContext() {
      if (typeof window === "undefined") return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (this.ttsAudioCtx && (this.ttsAudioDeviceDirty || this.ttsAudioCtx.state === "closed")) {
        try {
          this.ttsAudioCtx.close().catch(() => {});
        } catch {
          // ignore
        }
        this.ttsAudioCtx = null;
        this.ttsAudioDeviceDirty = false;
      }
      if (!this.ttsAudioCtx) {
        this.ttsAudioCtx = new AudioCtx();
      }
      if (this.ttsAudioCtx.state === "suspended") {
        this.ttsAudioCtx.resume().catch(() => {});
      }
      return this.ttsAudioCtx;
    },

    resetTtsAudioOutput() {
      this.stopSpeaking();
      if (this.ttsAudioCtx) {
        try {
          this.ttsAudioCtx.close().catch(() => {});
        } catch {
          // ignore
        }
        this.ttsAudioCtx = null;
      }
      this.ttsAudioDeviceDirty = false;
    },

    resolveSupertonicVoiceSlot(msg, gender) {
      const prefix = gender === "female" ? "F" : "M";
      const configured = gender === "female" ? (this.ttsSupertonicFemale || "F1") : (this.ttsSupertonicMale || "M1");
      const allAvailable = (this.ttsSupertonicVoices || [])
        .filter((v) => v.gender === gender || String(v.id || "").startsWith(prefix))
        .map((v) => v.id);
      const basePool = allAvailable.length > 0 ? allAvailable : [`${prefix}1`, `${prefix}2`, `${prefix}3`, `${prefix}4`, `${prefix}5`];
      const pool = [configured, ...basePool.filter((id) => id !== configured)];

      if (!msg || !this.activeSession) {
        return { voice: pool[0], speedFactor: 1.0 };
      }

      const targetGender = gender || "male";
      const orderedIds = [];
      const pushUnique = (id) => {
        if (id && !orderedIds.includes(id)) orderedIds.push(id);
      };

      const gm = this.gameMasters.find((g) => g.id === this.activeSession.gameMasterId);
      if (gm && (gm.voiceGender || "male") === targetGender) {
        pushUnique(`gm:${gm.id}`);
      }

      for (const c of [...this.activeCast, ...this.activeResidents]) {
        if ((c.voiceGender || "") === targetGender) {
          pushUnique(`char:${c.id}`);
        }
      }

      const speakerKey = msg.kind === "narrator"
        ? `gm:${msg.speakerId || this.activeSession.gameMasterId}`
        : `char:${msg.speakerId || msg.speakerName || msg.id}`;
      pushUnique(speakerKey);

      const slotIndex = Math.max(0, orderedIds.indexOf(speakerKey));
      const voice = pool[slotIndex % pool.length];
      const cycle = Math.floor(slotIndex / pool.length);
      const speedFactor = cycle === 0 ? 1.0 : (cycle % 2 === 1 ? 0.94 : 1.07);
      return { voice, speedFactor };
    },

    splitTtsChunks(text, maxWords = 40, maxChars = 240) {
      const clean = String(text || "")
        .replace(/\{\{\s*(?:sl|gm)\s*:[\s\S]*?\}\}/gi, " ")
        .replace(/(?<!\[)\[[^\[\]\n]+\](?!\])/g, " ")
        .replace(/\*\*([^*\n]+)\*\*/g, "$1")
        .replace(/\*([^*\n]+)\*/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
      if (!clean || !/[\p{L}\p{N}]/u.test(clean)) return [];
      const wordCount = (s) => s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
      if (wordCount(clean) <= maxWords && clean.length <= maxChars) return [clean];
      const sentences = clean.match(/[^.!?]+[.!?]+["'»”)]*|[^.!?]+$/g) || [clean];
      const chunks = [];
      let current = "";
      let currentWords = 0;
      for (const rawSentence of sentences) {
        const s = rawSentence.trim();
        if (!s || !/[\p{L}\p{N}]/u.test(s)) continue;
        const sWords = wordCount(s);
        const wouldExceedWords = currentWords + sWords > maxWords;
        const wouldExceedChars = current.length + 1 + s.length > maxChars;
        if (current && (wouldExceedWords || wouldExceedChars)) {
          chunks.push(current);
          current = s;
          currentWords = sWords;
        } else {
          current = current ? `${current} ${s}` : s;
          currentWords += sWords;
        }
      }
      if (current && /[\p{L}\p{N}]/u.test(current)) chunks.push(current);
      return chunks;
    },

    setTtsCacheBuffer(key, arrayBuf) {
      if (this.ttsBufferCache.has(key)) this.ttsBufferCache.delete(key);
      this.ttsBufferCache.set(key, arrayBuf);
      if (this.ttsBufferCache.size > 40) {
        const oldest = this.ttsBufferCache.keys().next().value;
        if (oldest) this.ttsBufferCache.delete(oldest);
      }
    },

    async fetchLocalTtsRawBytes(engine, text, voice, speed, applyLexicon = true, priority = "high", signal = undefined) {
      const cacheKey = `${engine}|${voice}|${Number(speed || 1).toFixed(2)}|${applyLexicon ? "lex" : "raw"}|${text}`;
      const cached = this.ttsBufferCache.get(cacheKey);
      if (cached) {
        this.setTtsCacheBuffer(cacheKey, cached);
        return cached;
      }
      let inflight = this.ttsBufferInflight.get(cacheKey);
      if (!inflight) {
        inflight = (async () => {
          const res = await fetch("./api/tts/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal,
            body: JSON.stringify({
              engine,
              text,
              voice,
              speed,
              priority,
              sessionId: this.activeSession?.id || undefined,
              applyLexicon,
            }),
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || `${engine}-Fehler (${res.status})`);
          }
          const buf = await res.arrayBuffer();
          this.setTtsCacheBuffer(cacheKey, buf);
          return buf;
        })().finally(() => {
          this.ttsBufferInflight.delete(cacheKey);
        });
        this.ttsBufferInflight.set(cacheKey, inflight);
      }
      return await inflight;
    },

    async fetchLocalTtsAudioBuffer(ctx, engine, text, voice, speed, signal = undefined) {
      const rawBuf = await this.fetchLocalTtsRawBytes(engine, text, voice, speed, true, "high", signal);
      return await ctx.decodeAudioData(rawBuf.slice(0));
    },

    resolveLocalVoiceForEngine(engine, msg, gender) {
      if (engine === "piper") {
        const voice = gender === "female"
          ? (this.ttsPiperFemale || this.ttsPiperVoices[0]?.id || "de_DE-thorsten-medium")
          : (this.ttsPiperMale || this.ttsPiperVoices[0]?.id || "de_DE-thorsten-medium");
        return { voice, speedFactor: 1.0 };
      }
      return this.resolveSupertonicVoiceSlot(msg, gender);
    },

    async prefetchSampleVoices() {
      const samples = [
        { gender: "female", text: "Hallo! So klinge ich als weibliche Stimme in deinen Szenen." },
        { gender: "male", text: "Hallo! So klinge ich als männliche Stimme in deinen Szenen." },
      ];
      const engine = this.ttsEngine;
      for (const s of samples) {
        if (!this.isLocalTtsEngine() || !this.ttsPrefetch) return;
        const { voice } = this.resolveLocalVoiceForEngine(engine, null, s.gender);
        try {
          await this.fetchLocalTtsRawBytes(engine, s.text, voice, Number(this.ttsRate || 1), true, "low");
        } catch {
          // ignore background prefetch errors
        }
      }
    },

    async prefetchSupertonicMessages(messages) {
      if (!this.ttsPrefetch || this.ttsPlaybackActive || this.speakingMessageId) return;
      if (!Array.isArray(messages) || messages.length === 0 || this.ttsPrefetchQueueRunning) return;
      const speakable = messages.filter((m) => m && m.kind !== "user" && this.isSpeakableMessage(m));
      if (speakable.length === 0) return;

      this.ttsPrefetchQueueRunning = true;
      try {
        for (const msg of speakable) {
          if (!this.ttsPrefetch || this.ttsPlaybackActive || this.speakingMessageId) break;
          const cfg = this.resolveMessageTtsConfig(msg);
          const engine = cfg.engine;
          if (engine !== "piper" && engine !== "supertonic") continue;
          const gender = this.resolveMessageVoiceGender(msg);
          const voice = cfg.voice || this.resolveLocalVoiceForEngine(engine, msg, gender).voice;
          const speed = cfg.speed || Number(this.ttsRate || 1);
          const chunks = this.splitTtsChunks(msg.content);
          for (const chunk of chunks) {
            if (!this.ttsPrefetch || this.ttsPlaybackActive || this.speakingMessageId) break;
            try {
              await this.fetchLocalTtsRawBytes(engine, chunk, voice, speed, true, "low");
            } catch {
              break;
            }
          }
        }
      } finally {
        this.ttsPrefetchQueueRunning = false;
      }
    },

    normalizeTtsVoiceConfig(raw) {
      if (!raw || typeof raw !== "object") {
        return { engine: "", voice: "", speed: 1.0, pitch: 1.0 };
      }
      const engine = raw.engine === "piper" || raw.engine === "supertonic" || raw.engine === "browser" ? raw.engine : "";
      const voice = String(raw.voice || "");
      const speed = Math.max(0.5, Math.min(2.0, Number(raw.speed) || 1.0));
      const pitch = Math.max(0.5, Math.min(2.0, Number(raw.pitch) || 1.0));
      return { engine, voice, speed, pitch };
    },

    getVoiceSelectValue(form) {
      const cfg = form?.ttsVoice;
      if (!cfg || !cfg.engine || !cfg.voice) return "";
      return `${cfg.engine}:${cfg.voice}`;
    },

    setVoiceSelectValue(form, rawValue) {
      if (!form) return;
      if (!form.ttsVoice) {
        form.ttsVoice = { engine: "", voice: "", speed: 1.0, pitch: 1.0 };
      }
      const val = String(rawValue || "");
      const sep = val.indexOf(":");
      if (sep <= 0) {
        form.ttsVoice.engine = "";
        form.ttsVoice.voice = "";
        return;
      }
      form.ttsVoice.engine = val.slice(0, sep);
      form.ttsVoice.voice = val.slice(sep + 1);
    },

    setFormVoiceParam(form, field, rawVal) {
      if (!form) return;
      const current = this.normalizeTtsVoiceConfig(form.ttsVoice);
      const num = Math.max(0.5, Math.min(2.0, Number(rawVal) || 1.0));
      form.ttsVoice = { ...current, [field]: num };
    },

    resolveMessageTtsConfig(msg) {
      let speaker = null;
      if (msg?.kind === "user") {
        const pid = msg.speakerId || this.activeSession?.personaId;
        speaker = this.personas.find((p) => p.id === pid) || null;
      } else if (msg?.kind === "narrator") {
        const gmid = msg.speakerId || this.activeSession?.gameMasterId;
        speaker = this.gameMasters.find((g) => g.id === gmid) || null;
      } else if (msg?.kind === "character") {
        const sid = msg.speakerId || "";
        speaker = this.activeCast.find((c) => c.id === sid) ||
          this.activeResidents.find((c) => c.id === sid) ||
          this.characters.find((c) => c.id === sid) ||
          null;
      }
      const cfg = this.normalizeTtsVoiceConfig(speaker?.ttsVoice);
      if (cfg.engine && cfg.voice) {
        return cfg;
      }
      return {
        engine: this.ttsEngine || "browser",
        voice: "",
        speed: Number(this.ttsRate || 1.0),
        pitch: 1.0,
      };
    },

    previewFormVoice(form) {
      this.stopSpeaking();
      const cfg = this.normalizeTtsVoiceConfig(form?.ttsVoice);
      const gender = form?.voiceGender || "";
      const name = String(form?.name || "").trim() || "dein Charakter";
      const sample = `Hallo! Ich bin ${name}. So klinge ich in deinen Szenen.`;
      const engine = cfg.engine || this.ttsEngine || "browser";
      if (engine === "piper" || engine === "supertonic") {
        this.speakViaLocalEngine(engine, sample, gender, "", null, cfg.voice ? cfg : null);
        return;
      }
      this.speakViaBrowser(sample, gender, cfg.voice, cfg.speed, cfg.pitch, "");
    },

    async speakViaLocalEngine(engine, text, gender, messageId = "", msg = null, overrideCfg = null) {
      const slot = overrideCfg?.voice
        ? { voice: overrideCfg.voice, speedFactor: 1.0 }
        : this.resolveLocalVoiceForEngine(engine, msg, gender);
      const voice = slot.voice;
      const baseSpeed = overrideCfg?.speed ? Number(overrideCfg.speed) : Number(this.ttsRate || 1);
      const speed = Math.max(0.5, Math.min(2.0, Number((baseSpeed * slot.speedFactor).toFixed(2))));
      const pitch = Math.max(0.5, Math.min(2.0, Number(overrideCfg?.pitch || 1.0)));
      const ctx = this.unlockTtsAudioContext();
      if (!ctx) {
        this.error = "Web Audio API wird von diesem Browser nicht unterstützt.";
        return;
      }
      const chunks = this.splitTtsChunks(text);
      if (chunks.length === 0) return;

      const controller = new AbortController();
      this.ttsAbortController = controller;
      const signal = controller.signal;
      this.ttsPlaybackActive = true;
      this.error = "";
      try {
        let nextPromise = this.fetchLocalTtsAudioBuffer(ctx, engine, chunks[0], voice, speed, signal);
        for (let idx = 0; idx < chunks.length; idx++) {
          const audioBuffer = await nextPromise;
          if (signal.aborted) return;
          if (typeof document !== "undefined" && document.hidden && this.ttsStopOnHide) {
            this.stopSpeaking();
            return;
          }
          if (messageId && this.speakingMessageId !== messageId) return;
          if (idx + 1 < chunks.length) {
            nextPromise = this.fetchLocalTtsAudioBuffer(ctx, engine, chunks[idx + 1], voice, speed, signal);
          } else if (messageId) {
            // Warm up first chunk of the next message while the last chunk plays
            const upcoming = this.findNextSpeakableMessage(messageId);
            if (upcoming) {
              const upCfg = this.resolveMessageTtsConfig(upcoming);
              if (upCfg.engine === "piper" || upCfg.engine === "supertonic") {
                const upChunks = this.splitTtsChunks(upcoming.content);
                if (upChunks.length > 0) {
                  const upGender = this.resolveMessageVoiceGender(upcoming);
                  const upVoice = upCfg.voice || this.resolveLocalVoiceForEngine(upCfg.engine, upcoming, upGender).voice;
                  void this.fetchLocalTtsRawBytes(upCfg.engine, upChunks[0], upVoice, upCfg.speed || speed, true, "high", signal).catch(() => {});
                }
              }
            }
          }
          if (ctx.state === "suspended") {
            await Promise.race([
              ctx.resume().catch(() => {}),
              new Promise((r) => setTimeout(r, 400)),
            ]);
          }
          await new Promise((resolve) => {
            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.playbackRate.value = engine === "supertonic" ? speed : 1.0;
            if (pitch !== 1.0 && typeof source.detune !== "undefined") {
              source.detune.value = Math.round(1200 * Math.log2(pitch));
            }
            source.connect(ctx.destination);
            this.ttsAudioSource = source;
            this.ttsAudioResolve = resolve;
            source.onended = () => {
              if (this.ttsAudioSource === source) {
                this.ttsAudioSource = null;
              }
              if (this.ttsAudioResolve === resolve) {
                this.ttsAudioResolve = null;
              }
              resolve();
            };
            source.start(0);
          });
          if (messageId && this.speakingMessageId !== messageId) return;
        }

        if (!messageId) return;
        const nextMsg = this.findNextSpeakableMessage(messageId);
        if (!nextMsg) {
          this.speakingMessageId = "";
          return;
        }
        this.speechNextTimer = setTimeout(() => {
          this.speechNextTimer = null;
          if (this.speakingMessageId !== messageId) return;
          this.speakMessage(nextMsg);
        }, 450);
      } catch (err) {
        if (err?.name === "AbortError" || signal.aborted) {
          return;
        }
        if (messageId && this.speakingMessageId === messageId) {
          this.speakingMessageId = "";
        }
        this.error = err instanceof Error ? err.message : `${engine}-Wiedergabe fehlgeschlagen`;
      } finally {
        if (this.ttsAbortController === controller) {
          this.ttsAbortController = null;
        }
        if (!messageId || this.speakingMessageId !== messageId) {
          this.ttsPlaybackActive = false;
        }
      }
    },

    speakViaBrowser(cleanText, gender, explicitVoiceUri = "", rate = 1.0, pitch = 1.0, messageId = "") {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = "de-DE";
      const allVoices = window.speechSynthesis.getVoices();
      const explicitVoice = explicitVoiceUri ? allVoices.find((v) => v.uri === explicitVoiceUri) : null;
      if (explicitVoice) {
        utter.voice = explicitVoice;
        if (explicitVoice.lang) utter.lang = explicitVoice.lang;
      } else {
        const { voice, matchedGender } = this.pickGermanVoice(allVoices, gender);
        if (voice) {
          utter.voice = voice;
          if (voice.lang) utter.lang = voice.lang;
        }
        if (pitch === 1.0 && !matchedGender && gender) {
          utter.pitch = gender === "female" ? 1.12 : 0.86;
        }
      }
      utter.rate = rate || this.ttsRate || 1;
      if (pitch !== 1.0) utter.pitch = pitch;
      if (messageId) {
        utter.onend = () => {
          if (this.speakingMessageId !== messageId) return;
          const nextMsg = this.findNextSpeakableMessage(messageId);
          if (!nextMsg) {
            this.speakingMessageId = "";
            return;
          }
          this.speechNextTimer = setTimeout(() => {
            this.speechNextTimer = null;
            if (this.speakingMessageId !== messageId) return;
            this.speakMessage(nextMsg);
          }, 450);
        };
        utter.onerror = () => {
          if (this.speakingMessageId === messageId) {
            this.speakingMessageId = "";
          }
        };
        this.speakingMessageId = messageId;
      }
      window.speechSynthesis.speak(utter);
    },

    speakMessage(msg) {
      if (!msg?.id || this.isSceneStateMessage(msg)) return;
      this.stopSpeaking();
      const rawText = String(msg.content || "").trim();
      if (!rawText) return;

      const gender = this.resolveMessageVoiceGender(msg);
      const cfg = this.resolveMessageTtsConfig(msg);
      this.headerHidden = false;
      if (cfg.engine === "piper" || cfg.engine === "supertonic") {
        this.speakingMessageId = msg.id;
        this.speakViaLocalEngine(cfg.engine, rawText, gender, msg.id, msg, cfg.voice ? cfg : null);
        return;
      }

      const cleanText = this.splitTtsChunks(rawText, 200).join(" ");
      if (!cleanText) return;
      this.speakViaBrowser(cleanText, gender, cfg.voice, cfg.speed, cfg.pitch, msg.id);
    },

    previewTtsVoice(gender) {
      this.stopSpeaking();
      const sample = gender === "female"
        ? "Hallo! So klinge ich als weibliche Stimme in deinen Szenen."
        : "Hallo! So klinge ich als männliche Stimme in deinen Szenen.";
      if (this.isLocalTtsEngine()) {
        this.speakViaLocalEngine(this.ttsEngine, sample, gender);
        return;
      }
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const utter = new SpeechSynthesisUtterance(sample);
      utter.lang = "de-DE";
      const { voice, matchedGender } = this.pickGermanVoice(window.speechSynthesis.getVoices(), gender);
      if (voice) {
        utter.voice = voice;
        if (voice.lang) utter.lang = voice.lang;
      }
      utter.rate = this.ttsRate || 1;
      if (!matchedGender) {
        utter.pitch = gender === "female" ? 1.12 : 0.86;
      }
      window.speechSynthesis.speak(utter);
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
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Nachricht konnte nicht gespeichert werden");
        return;
      }
      this.activeSession = data.item;
      this.sessions = this.sessions.map((s) => (s.id === data.item.id ? data.item : s));
      this.cancelEditMessage();
    },

    async deleteChatMessage(messageId, fromHere = false) {
      if (!this.activeSession?.id || !messageId) return;
      const question = fromHere
        ? "Diese Nachricht und alle nachfolgenden Antworten entfernen?"
        : "Diese Nachricht wirklich löschen?";
      if (!confirm(question)) return;
      const suffix = fromHere ? "?fromHere=1" : "";
      const res = await fetch(
        `./api/sessions/${encodeURIComponent(this.activeSession.id)}/messages/${encodeURIComponent(messageId)}${suffix}`,
        { method: "DELETE" },
      );
      const data = await res.json();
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

    async sendTurn(event) {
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

    async nudgeCharacter(event) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id || !this.activeSession || this.turnLoading) return;
      this.showNotesPanel = false;
      await this.executeTurn({ forceCharacterId: id });
    },

    async addCharacterToActiveSession(event) {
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
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Charakter konnte nicht hinzugefügt werden");
        return;
      }
      this.activeSession = data.item;
      this.sessions = this.sessions.map((s) => s.id === data.item.id ? data.item : s);
      const char = this.characters.find((c) => c.id === id);
      this.notify(`${char?.name || id} zur Szene "${data.item.title}" hinzugefügt.`);
    },

    async executeTurn(payload) {
      const prevIds = new Set((this.activeSession?.messages || []).map((m) => m.id));
      this.turnLoading = true;
      this.scrollToBottom();
      try {
        const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/turn`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const rawText = await res.text();
        let data = {};
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch {
          data = { error: rawText.slice(0, 200) || `HTTP ${res.status}` };
        }
        if (!res.ok) {
          alert(data.error || "Fehler beim Turn");
          return;
        }
        const added = (data.session?.messages || []).filter((m) => !prevIds.has(m.id));
        this.markFreshMessages(added);
        this.activeSession = data.session;
        this.sceneStateDraft = data.session.sceneState || "";
        this.gmNotesDraft = data.session.gmNotes || "";
        this.compressedSummaryDraft = data.session.compressedSummary || "";
        this.sessions = this.sessions.map((s) => s.id === data.session.id ? data.session : s);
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
      const prevIds = new Set((this.activeSession?.messages || []).map((m) => m.id));
      this.imageLoading = true;
      try {
        const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/scene-image`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || "Bildgenerierung fehlgeschlagen");
          return;
        }
        const added = (data.session?.messages || []).filter((m) => !prevIds.has(m.id));
        this.markFreshMessages(added);
        this.activeSession = data.session;
        this.sessions = this.sessions.map((s) => s.id === data.session.id ? data.session : s);
        const firstReadTarget = added[0];
        this.scrollToMessageStart(firstReadTarget?.id);
      } finally {
        this.imageLoading = false;
      }
    },

    notify(message, level = "success", timeout = 3000) {
      globalThis.dispatchEvent(
        new CustomEvent("showSystemAlert", {
          detail: { message, level, timeout },
        }),
      );
    },

    toggleNotesPanel() {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      this.showNotesPanel = !this.showNotesPanel;
      if (this.showNotesPanel) {
        this.loadSessionPromptPreview();
        this.refreshLatestAudioExport();
      }
    },

    async loadSessionPromptPreview() {
      if (!this.activeSession?.id) return;
      this.sessionPromptLoading = true;
      try {
        const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/prompt-preview`);
        if (res.ok) {
          const data = await res.json();
          this.sessionPromptPreview = data.preview || "";
        }
      } finally {
        this.sessionPromptLoading = false;
      }
    },

    formatChatText(raw) {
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

    openHelpModal() {
      this.showHelpModal = true;
    },

    closeHelpModal() {
      this.showHelpModal = false;
    },

    get workshopAsideStyle() {
      return this.showWorkshop
        ? `--workshop-width: ${this.workshopWidth}px`
        : `display: none; --workshop-width: ${this.workshopWidth}px`;
    },

    startWorkshopResize(event) {
      if (!event || globalThis.innerWidth < 768) return;
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = this.workshopWidth;
      this.workshopResizing = true;

      const onMove = (moveEvent) => {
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

    onThreadTouchStart(event) {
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

    onThreadTouchMove(event) {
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
          this.sessionModelIdDraft = updated.modelId || "";
          this.sessionImageModelIdDraft = updated.imageModelId || "";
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

    onWorkshopDragOver(event) {
      if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
      }
    },

    handleWorkshopFileSelect(event) {
      const file = event?.target?.files?.[0];
      if (file) this.processWorkshopImageFile(file);
      if (event?.target) event.target.value = "";
    },

    handleWorkshopPaste(event) {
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

    handleWorkshopDrop(event) {
      if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      const file = event?.dataTransfer?.files?.[0];
      if (file && file.type.startsWith("image/")) {
        this.processWorkshopImageFile(file);
      }
    },

    clearWorkshopAttachedImage() {
      this.workshopAttachedImage = null;
    },

    processWorkshopImageFile(file) {
      const reader = new FileReader();
      reader.onload = (e) => {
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
          ctx.drawImage(img, 0, 0, width, height);
          this.workshopAttachedImage = canvas.toDataURL("image/jpeg", 0.82);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    },

    async sendWorkshop(event) {
      event?.preventDefault?.();
      const text = this.workshopInput.trim();
      const image = this.workshopAttachedImage;
      if ((!text && !image) || this.workshopLoading) return;
      if (this.workshopModelId) {
        localStorage.setItem("skaldmate_workshop_model_v1", this.workshopModelId);
      }
      this.workshopMessages = [...this.workshopMessages, {
        role: "user",
        content: text || "Bitte analysiere dieses Bild.",
        image: image || undefined,
      }];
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
        let data = {};
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch {
          data = { error: rawText.slice(0, 200) || `HTTP ${res.status}` };
        }
        if (!res.ok) {
          this.workshopMessages = [...this.workshopMessages, { role: "assistant", content: "Fehler: " + (data.error || `HTTP ${res.status}`) }];
          this.persistWorkshopMessages();
          return;
        }
        this.workshopMessages = [...this.workshopMessages, {
          role: "assistant",
          content: data.reply,
          toolsUsed: data.toolsUsed || [],
        }];
        this.persistWorkshopMessages();
        if (data.mutated) {
          const prevSessionId = this.activeSession?.id;
          await this.loadAll();
          if (prevSessionId) {
            const refreshed = this.sessions.find((s) => s.id === prevSessionId);
            if (refreshed) {
              this.activeSession = refreshed;
              this.sessionTitleDraft = refreshed.title || "";
              this.sessionModelIdDraft = refreshed.modelId || "";
              this.sessionImageModelIdDraft = refreshed.imageModelId || "";
              this.sessionAllowExtrasDraft = allowExtrasToMode(refreshed.allowExtras);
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
        this.workshopMessages = [...this.workshopMessages, { role: "assistant", content: `Fehler bei Werkstatt-Anfrage: ${msg}` }];
        this.persistWorkshopMessages();
      } finally {
        this.workshopLoading = false;
      }
    },

    async saveSceneState() {
      if (!this.activeSession) return;
      const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: this.sessionTitleDraft,
          modelId: this.sessionModelIdDraft || "",
          imageModelId: this.sessionImageModelIdDraft || "",
          allowExtras: modeToAllowExtras(this.sessionAllowExtrasDraft),
          sceneState: this.sceneStateDraft,
          gmNotes: this.gmNotesDraft,
          compressedSummary: this.compressedSummaryDraft,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
        this.sessions = this.sessions.map((s) => s.id === data.item.id ? data.item : s);
        this.loadSessionPromptPreview();
        this.notify("Szenenzustand & Notizen gespeichert.");
      }
    },

    async addInventoryItem(event) {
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
        const data = await res.json();
        this.activeSession = data.item;
        this.sessions = this.sessions.map((s) => s.id === data.item.id ? data.item : s);
        this.newInventoryItem = "";
      }
    },

    async removeInventoryItem(event) {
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
        const data = await res.json();
        this.activeSession = data.item;
        this.sessions = this.sessions.map((s) => s.id === data.item.id ? data.item : s);
      }
    },

    async changeSessionLocation(event) {
      const nextLocId = event?.target?.value;
      if (!this.activeSession || !nextLocId) return;
      const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationId: nextLocId }),
      });
      if (res.ok) {
        const data = await res.json();
        this.activeSession = data.item;
        this.sessions = this.sessions.map((s) => s.id === data.item.id ? data.item : s);
        this.notify("Ort der Szene gewechselt.", "info");
      }
    },

    closeEditor() {
      this.viewMode = "home";
    },

    // Character CRUD
    newCharacterForm() {
      this.charForm = {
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
        ttsVoice: this.normalizeTtsVoiceConfig(null),
        modelId: "",
        portraitFile: "",
      };
      this.charTagInput = "";
      this.editorType = "character";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    editCharacterItem(event) {
      const id = event?.currentTarget?.dataset?.id;
      const c = this.characters.find((x) => x.id === id);
      if (!c) return;
      this.charForm = {
        ...c,
        clan: c.clan || "",
        tags: Array.isArray(c.tags) ? [...c.tags] : [],
        inventory: Array.isArray(c.inventory) ? [...c.inventory] : [],
        exampleDialogue: c.exampleDialogue || "",
        relationships: c.relationships || "",
        portraitPrompt: c.portraitPrompt || "",
        voiceGender: c.voiceGender || "",
        ttsVoice: this.normalizeTtsVoiceConfig(c.ttsVoice),
        modelId: c.modelId || "",
        portraitFile: c.portraitFile || "",
      };
      this.charTagInput = "";
      this.editorType = "character";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    async saveCharacterForm(event) {
      event?.preventDefault?.();
      if (this.charTagInput.trim()) {
        this.addCharTagFromInput();
      }
      if (this.charInventoryInput.trim()) {
        this.addCharInventoryFromInput();
      }
      const res = await fetch("./api/characters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...this.charForm,
          tags: Array.isArray(this.charForm.tags) ? this.charForm.tags : [],
          inventory: Array.isArray(this.charForm.inventory) ? this.charForm.inventory : [],
          modelId: this.charForm.modelId || undefined,
          portraitFile: this.charForm.portraitFile || undefined,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.error || "Charakter konnte nicht gespeichert werden.");
        return;
      }
      const data = await res.json();
      this.charForm = {
        ...data.item,
        clan: data.item.clan || "",
        tags: Array.isArray(data.item.tags) ? [...data.item.tags] : [],
        inventory: Array.isArray(data.item.inventory) ? [...data.item.inventory] : [],
        exampleDialogue: data.item.exampleDialogue || "",
        relationships: data.item.relationships || "",
        portraitPrompt: data.item.portraitPrompt || "",
        modelId: data.item.modelId || "",
        portraitFile: data.item.portraitFile || "",
      };
      await this.loadAll();
      this.notify(`Charakter "${data.item.name}" gespeichert.`);
    },
    async deleteEntityWithGuard(url, confirmMessage) {
      if (!confirm(confirmMessage)) return;
      const res = await fetch(url, { method: "DELETE" });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.error || "Löschen fehlgeschlagen.");
        return;
      }
      await this.loadAll();
      this.closeEditor();
    },
    async deleteCharacterForm() {
      if (!this.charForm.id) return;
      await this.deleteEntityWithGuard(
        `./api/characters/${encodeURIComponent(this.charForm.id)}`,
        `Charakter "${this.charForm.name || this.charForm.id}" wirklich löschen?`,
      );
    },
    async generatePortrait() {
      if (!this.charForm.id || this.portraitLoading) return;
      this.portraitLoading = true;
      try {
        const res = await fetch(`./api/characters/${encodeURIComponent(this.charForm.id)}/portrait`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: this.charForm.portraitPrompt || undefined,
            imageModelId: this.newSessionForm.imageModelId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || "Porträt-Fehler");
          return;
        }
        this.charForm.portraitFile = data.fileName;
        if (data.item?.portraitPrompt) {
          this.charForm.portraitPrompt = data.item.portraitPrompt;
        }
        await this.loadAll();
      } finally {
        this.portraitLoading = false;
      }
    },
    async deletePortrait() {
      if (!this.charForm.id || !this.charForm.portraitFile) return;
      if (!confirm(`Porträt von "${this.charForm.name || this.charForm.id}" wirklich löschen?`)) return;
      const res = await fetch(`./api/characters/${encodeURIComponent(this.charForm.id)}/portrait`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(data.error || "Porträt konnte nicht gelöscht werden.");
        return;
      }
      this.charForm.portraitFile = "";
      await this.loadAll();
      this.notify("Porträt entfernt.");
    },

    // Persona CRUD
    newPersonaForm() {
      this.personaForm = { id: "", name: "", role: "", appearance: "", traits: "", background: "", voiceGender: "", ttsVoice: this.normalizeTtsVoiceConfig(null), portraitFile: "", isDefault: false };
      this.editorType = "persona";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    editPersonaItem(event) {
      const id = event?.currentTarget?.dataset?.id;
      const p = this.personas.find((x) => x.id === id);
      if (!p) return;
      this.personaForm = { ...p, voiceGender: p.voiceGender || "", ttsVoice: this.normalizeTtsVoiceConfig(p.ttsVoice), portraitFile: p.portraitFile || "", isDefault: Boolean(p.isDefault) };
      this.editorType = "persona";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    async savePersonaForm(event) {
      event?.preventDefault?.();
      const res = await fetch("./api/personas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...this.personaForm,
          portraitFile: this.personaForm.portraitFile || undefined,
          isDefault: Boolean(this.personaForm.isDefault),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        this.personaForm = { ...data.item, portraitFile: data.item.portraitFile || "", isDefault: Boolean(data.item.isDefault) };
        await this.loadAll();
        this.notify(`Persona "${data.item.name}" gespeichert.`);
        this.closeEditor();
      }
    },
    async generatePersonaPortrait() {
      if (!this.personaForm.id || this.personaPortraitLoading) return;
      this.personaPortraitLoading = true;
      try {
        const res = await fetch(`./api/personas/${encodeURIComponent(this.personaForm.id)}/portrait`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageModelId: this.newSessionForm.imageModelId || undefined }),
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || "Porträt-Fehler");
          return;
        }
        this.personaForm.portraitFile = data.fileName;
        await this.loadAll();
      } finally {
        this.personaPortraitLoading = false;
      }
    },
    async deletePersonaPortrait() {
      if (!this.personaForm.id || !this.personaForm.portraitFile) return;
      if (!confirm(`Porträt von "${this.personaForm.name || this.personaForm.id}" wirklich löschen?`)) return;
      const res = await fetch(`./api/personas/${encodeURIComponent(this.personaForm.id)}/portrait`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(data.error || "Porträt konnte nicht gelöscht werden.");
        return;
      }
      this.personaForm.portraitFile = "";
      await this.loadAll();
      this.notify("Porträt entfernt.");
    },
    async deletePersonaForm() {
      if (!this.personaForm.id) return;
      await this.deleteEntityWithGuard(
        `./api/personas/${encodeURIComponent(this.personaForm.id)}`,
        `Persona "${this.personaForm.name || this.personaForm.id}" wirklich löschen?`,
      );
    },

    // Location CRUD
    newLocationForm() {
      this.locationForm = {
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
      };
      this.editorType = "location";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    editLocationItem(event) {
      const id = event?.currentTarget?.dataset?.id;
      const l = this.locations.find((x) => x.id === id);
      if (!l) return;
      this.locationForm = {
        ...l,
        parentId: l.parentId || "",
        residentIds: Array.isArray(l.residentIds) ? [...l.residentIds] : [],
        connectedLocationIds: Array.isArray(l.connectedLocationIds) ? [...l.connectedLocationIds] : [],
        openingMessage: l.openingMessage || "",
        defaultSceneState: l.defaultSceneState || "",
        imagePrompt: l.imagePrompt || "",
        imageFile: l.imageFile || "",
        mapPrompt: l.mapPrompt || "",
        mapFile: l.mapFile || "",
      };
      this.editorType = "location";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    isResidentSelected(charId) {
      return Array.isArray(this.locationForm.residentIds) && this.locationForm.residentIds.includes(charId);
    },
    toggleLocationResident(event) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id) return;
      const current = Array.isArray(this.locationForm.residentIds) ? this.locationForm.residentIds : [];
      if (current.includes(id)) {
        this.locationForm.residentIds = current.filter((x) => x !== id);
      } else {
        this.locationForm.residentIds = [...current, id];
      }
    },
    isLocationPortalSelected(locId) {
      return Array.isArray(this.locationForm.connectedLocationIds) && this.locationForm.connectedLocationIds.includes(locId);
    },
    toggleLocationPortal(event) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id) return;
      const current = Array.isArray(this.locationForm.connectedLocationIds) ? this.locationForm.connectedLocationIds : [];
      if (current.includes(id)) {
        this.locationForm.connectedLocationIds = current.filter((x) => x !== id);
      } else {
        this.locationForm.connectedLocationIds = [...current, id];
      }
    },
    async saveLocationForm(event) {
      event?.preventDefault?.();
      const res = await fetch("./api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...this.locationForm,
          parentId: this.locationForm.parentId || undefined,
          residentIds: this.locationForm.residentIds || [],
          connectedLocationIds: this.locationForm.connectedLocationIds || [],
          imageFile: this.locationForm.imageFile || undefined,
          mapFile: this.locationForm.mapFile || undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        this.locationForm = {
          ...data.item,
          parentId: data.item.parentId || "",
          residentIds: Array.isArray(data.item.residentIds) ? [...data.item.residentIds] : [],
          connectedLocationIds: Array.isArray(data.item.connectedLocationIds) ? [...data.item.connectedLocationIds] : [],
          openingMessage: data.item.openingMessage || "",
          defaultSceneState: data.item.defaultSceneState || "",
          imagePrompt: data.item.imagePrompt || "",
          imageFile: data.item.imageFile || "",
          mapPrompt: data.item.mapPrompt || "",
          mapFile: data.item.mapFile || "",
        };
        await this.loadAll();
        this.notify(`Ort "${data.item.name}" gespeichert.`);
        this.closeEditor();
      }
    },
    async generateLocationImage() {
      if (!this.locationForm.id || this.locationImageLoading) return;
      this.locationImageLoading = true;
      try {
        const res = await fetch(`./api/locations/${encodeURIComponent(this.locationForm.id)}/image`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: this.locationForm.imagePrompt || undefined,
            imageModelId: this.newSessionForm.imageModelId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || "Ortsbild-Fehler");
          return;
        }
        this.locationForm.imageFile = data.fileName;
        if (data.item?.imagePrompt) {
          this.locationForm.imagePrompt = data.item.imagePrompt;
        }
        await this.loadAll();
      } finally {
        this.locationImageLoading = false;
      }
    },
    async generateLocationMap() {
      if (!this.locationForm.id || this.locationMapLoading) return;
      this.locationMapLoading = true;
      try {
        const res = await fetch(`./api/locations/${encodeURIComponent(this.locationForm.id)}/map`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: this.locationForm.mapPrompt || undefined,
            imageModelId: this.newSessionForm.imageModelId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || "Karten-Fehler");
          return;
        }
        this.locationForm.mapFile = data.fileName;
        if (data.item?.mapPrompt) {
          this.locationForm.mapPrompt = data.item.mapPrompt;
        }
        await this.loadAll();
        this.notify("Ortskarte generiert.");
      } finally {
        this.locationMapLoading = false;
      }
    },
    async elaborateLocationMap() {
      if (!this.locationForm.name?.trim() || this.locationElaborateLoading) return;
      this.locationElaborateLoading = true;
      try {
        const res = await fetch("./api/locations/elaborate-map", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: this.locationForm.id || undefined,
            name: this.locationForm.name.trim(),
            description: this.locationForm.description || "",
            atmosphere: this.locationForm.atmosphere || "",
            details: this.locationForm.details || "",
            mapPrompt: this.locationForm.mapPrompt || "",
            modelId: this.newSessionForm.modelId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || "KI-Ausarbeitung fehlgeschlagen");
          return;
        }
        if (data.description) this.locationForm.description = data.description;
        if (data.mapPrompt) this.locationForm.mapPrompt = data.mapPrompt;
        this.notify("Beschreibung & Karten-Prompt ausgearbeitet (noch speichern!).");
      } finally {
        this.locationElaborateLoading = false;
      }
    },
    async deleteLocationForm() {
      if (!this.locationForm.id) return;
      await this.deleteEntityWithGuard(
        `./api/locations/${encodeURIComponent(this.locationForm.id)}`,
        `Ort "${this.locationForm.name || this.locationForm.id}" wirklich löschen?`,
      );
    },

    // GameMaster CRUD
    newGmForm() {
      this.gmForm = {
        id: "",
        name: "",
        style: "neutral",
        narrationFrequency: "dann_und_wann",
        systemPrompt: "",
        voiceGender: "",
        ttsVoice: this.normalizeTtsVoiceConfig(null),
        modelId: "",
        allowExtras: true,
      };
      this.editorType = "gamemaster";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    editGmItem(event) {
      const id = event?.currentTarget?.dataset?.id;
      const g = this.gameMasters.find((x) => x.id === id);
      if (!g) return;
      this.gmForm = {
        ...g,
        narrationFrequency: g.narrationFrequency || "dann_und_wann",
        voiceGender: g.voiceGender || "",
        ttsVoice: this.normalizeTtsVoiceConfig(g.ttsVoice),
        modelId: g.modelId || "",
        allowExtras: g.allowExtras !== false,
      };
      this.editorType = "gamemaster";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    async saveGmForm(event) {
      event?.preventDefault?.();
      const res = await fetch("./api/gamemasters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...this.gmForm,
          modelId: this.gmForm.modelId || undefined,
          allowExtras: Boolean(this.gmForm.allowExtras),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        await this.loadAll();
        this.notify(`Spielleiter "${data.item?.name || this.gmForm.name}" gespeichert.`);
        this.closeEditor();
      }
    },
    async deleteGmForm() {
      if (!this.gmForm.id) return;
      await this.deleteEntityWithGuard(
        `./api/gamemasters/${encodeURIComponent(this.gmForm.id)}`,
        `Spielleiter "${this.gmForm.name || this.gmForm.id}" wirklich löschen?`,
      );
    },

    // Scene Template CRUD & Quick Start
    newSceneForm() {
      const defPersona = this.personas.find((p) => p.isDefault);
      this.sceneForm = {
        id: "",
        title: "",
        locationId: this.locations[0]?.id || "",
        personaId: defPersona?.id || "",
        characterIds: [],
        gameMasterId: this.gameMasters[0]?.id || "chronist",
        modelId: this.textModels[0]?.id || "",
        imageModelId: this.imageModels[0]?.id || "",
        allowExtrasMode: "",
        openingMessage: "",
        sceneState: "",
        inventory: [],
        gmNotes: "",
      };
      this.sceneInventoryInput = "";
      this.editorType = "scene";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    editSceneItem(event) {
      const id = event?.currentTarget?.dataset?.id;
      const sc = this.scenes.find((x) => x.id === id);
      if (!sc) return;
      this.sceneForm = {
        ...sc,
        personaId: sc.personaId || "",
        characterIds: Array.isArray(sc.characterIds) ? [...sc.characterIds] : [],
        modelId: sc.modelId || "",
        imageModelId: sc.imageModelId || "",
        allowExtrasMode: allowExtrasToMode(sc.allowExtras),
        openingMessage: sc.openingMessage || "",
        sceneState: sc.sceneState || "",
        inventory: Array.isArray(sc.inventory) ? [...sc.inventory] : [],
        gmNotes: sc.gmNotes || "",
      };
      this.sceneInventoryInput = "";
      this.editorType = "scene";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },
    isSceneCharSelected(charId) {
      return Array.isArray(this.sceneForm.characterIds) && this.sceneForm.characterIds.includes(charId);
    },
    toggleSceneChar(event) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id) return;
      const current = Array.isArray(this.sceneForm.characterIds) ? this.sceneForm.characterIds : [];
      if (current.includes(id)) {
        this.sceneForm.characterIds = current.filter((x) => x !== id);
      } else {
        this.sceneForm.characterIds = [...current, id];
      }
    },
    async saveSceneForm(event) {
      event?.preventDefault?.();
      if (this.sceneInventoryInput.trim()) {
        this.addSceneInventoryFromInput();
      }
      const { allowExtrasMode, ...scenePayload } = this.sceneForm;
      const res = await fetch("./api/scenes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...scenePayload,
          inventory: Array.isArray(this.sceneForm.inventory) ? this.sceneForm.inventory : [],
          personaId: this.sceneForm.personaId || undefined,
          modelId: this.sceneForm.modelId || undefined,
          imageModelId: this.sceneForm.imageModelId || undefined,
          allowExtras: modeToAllowExtras(allowExtrasMode),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        this.sceneForm = {
          ...data.item,
          personaId: data.item.personaId || "",
          characterIds: Array.isArray(data.item.characterIds) ? [...data.item.characterIds] : [],
          modelId: data.item.modelId || "",
          imageModelId: data.item.imageModelId || "",
          allowExtrasMode: allowExtrasToMode(data.item.allowExtras),
          openingMessage: data.item.openingMessage || "",
          sceneState: data.item.sceneState || "",
          inventory: Array.isArray(data.item.inventory) ? [...data.item.inventory] : [],
          gmNotes: data.item.gmNotes || "",
        };
        await this.loadAll();
        this.notify(`Szene "${data.item.title}" gespeichert.`);
      }
    },
    async deleteSceneForm() {
      if (!this.sceneForm.id) return;
      if (!confirm(`Szene "${this.sceneForm.title || this.sceneForm.id}" wirklich löschen?`)) return;
      const res = await fetch(`./api/scenes/${encodeURIComponent(this.sceneForm.id)}`, { method: "DELETE" });
      if (res.ok) {
        await this.loadAll();
        this.notify("Szene gelöscht.");
        this.closeEditor();
      }
    },
    async startChatFromScene(event) {
      event?.stopPropagation?.();
      const id = event?.currentTarget?.dataset?.id;
      if (!id || this.sceneStartLoading) return;
      this.sceneStartLoading = true;
      try {
        const res = await fetch(`./api/scenes/${encodeURIComponent(id)}/start`, {
          method: "POST",
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          alert(errData.error || "Aktion fehlgeschlagen.");
          return;
        }
        const data = await res.json();
        this.sessions = [data.item, ...this.sessions];
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
        this.sceneStateDraft = data.item.sceneState || "";
        this.gmNotesDraft = data.item.gmNotes || "";
        this.compressedSummaryDraft = data.item.compressedSummary || "";
        this.sidebarTab = "sessions";
        this.viewMode = "chat";
        this.mobileMenuOpen = false;
        this.scrollToBottom();
      } finally {
        this.sceneStartLoading = false;
      }
    },
    async startChatFromSceneForm() {
      if (!this.sceneForm.title?.trim() || !this.sceneForm.locationId || this.creatingSession) return;
      this.creatingSession = true;
      try {
        const res = await fetch("./api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: this.sceneForm.title.trim(),
            locationId: this.sceneForm.locationId,
            personaId: this.sceneForm.personaId || undefined,
            characterIds: this.sceneForm.characterIds || [],
            gameMasterId: this.sceneForm.gameMasterId || "chronist",
            modelId: this.sceneForm.modelId || undefined,
            imageModelId: this.sceneForm.imageModelId || undefined,
            allowExtras: modeToAllowExtras(this.sceneForm.allowExtrasMode),
            sceneState: this.sceneForm.sceneState || "",
            gmNotes: this.sceneForm.gmNotes || "",
            openingMessage: this.sceneForm.openingMessage || undefined,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          alert(errData.error || "Aktion fehlgeschlagen.");
          return;
        }
        const data = await res.json();
        this.sessions = [data.item, ...this.sessions];
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
        this.sceneStateDraft = data.item.sceneState || "";
        this.gmNotesDraft = data.item.gmNotes || "";
        this.compressedSummaryDraft = data.item.compressedSummary || "";
        this.sidebarTab = "sessions";
        this.viewMode = "chat";
        this.scrollToBottom();
      } finally {
        this.creatingSession = false;
      }
    },
    async saveNewSessionAsScene() {
      if (!this.newSessionForm.title?.trim() || !this.newSessionForm.locationId) {
        alert("Bitte Titel und Ort angeben.");
        return;
      }
      const res = await fetch("./api/scenes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: this.newSessionForm.title.trim(),
          locationId: this.newSessionForm.locationId,
          personaId: this.newSessionForm.personaId || undefined,
          characterIds: this.newSessionForm.characterIds || [],
          gameMasterId: this.newSessionForm.gameMasterId || "chronist",
          modelId: this.newSessionForm.modelId || undefined,
          imageModelId: this.newSessionForm.imageModelId || undefined,
          allowExtras: modeToAllowExtras(this.newSessionForm.allowExtrasMode),
          openingMessage: this.newSessionForm.openingMessage || "",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        await this.loadAll();
        this.notify(`Szene "${data.item.title}" gespeichert.`);
      }
    },
    async refreshLatestAudioExport() {
      if (!this.activeSession?.id) {
        this.latestAudioExport = null;
        return;
      }
      try {
        const res = await fetch(`./api/sessions/${encodeURIComponent(this.activeSession.id)}/export-audio/latest?meta=1`);
        if (!res.ok) {
          this.latestAudioExport = null;
          return;
        }
        const data = await res.json();
        this.latestAudioExport = data?.available ? data : null;
      } catch {
        this.latestAudioExport = null;
      }
    },

    async exportSessionAudio() {
      if (!this.activeSession?.id || this.exportAudioLoading) return;
      const sessionId = this.activeSession.id;
      this.exportAudioLoading = true;
      this.exportAudioPercent = 0;
      this.exportAudioLabel = "Starte Audio-Synthese...";
      this.error = "";
      try {
        const startRes = await fetch(`./api/sessions/${encodeURIComponent(sessionId)}/export-audio`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            engine: this.ttsEngine === "piper" ? "piper" : "supertonic",
            piperVoice: this.ttsPiperMale || this.ttsPiperFemale || "de_DE-thorsten-medium",
          }),
        });
        const startData = await startRes.json().catch(() => ({}));
        if (!startRes.ok || !startData.jobId) {
          throw new Error(startData.error || `Audio-Export fehlgeschlagen (${startRes.status})`);
        }
        const jobId = startData.jobId;
        this.exportAudioLabel = `Rendere 0 / ${startData.totalChunks || 0} Blöcke...`;

        while (true) {
          await new Promise((r) => setTimeout(r, 600));
          const statusRes = await fetch(
            `./api/sessions/${encodeURIComponent(sessionId)}/export-audio/${encodeURIComponent(jobId)}`,
          );
          const statusData = await statusRes.json().catch(() => ({}));
          if (!statusRes.ok) {
            throw new Error(statusData.error || `Status-Fehler (${statusRes.status})`);
          }
          this.exportAudioPercent = Number(statusData.percent || 0);
          if (statusData.phase === "encoding") {
            this.exportAudioPercent = 98;
            this.exportAudioLabel = "Encodiere MP3 mit ffmpeg...";
          } else if (statusData.phase === "done") {
            this.exportAudioPercent = 100;
            this.exportAudioLabel = "Download startet...";
            await this.refreshLatestAudioExport();
            const a = document.createElement("a");
            a.href = `./api/sessions/${encodeURIComponent(sessionId)}/export-audio/${encodeURIComponent(jobId)}/download`;
            a.download = statusData.fileName || `${sessionId}.mp3`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            break;
          } else if (statusData.status === "error") {
            throw new Error(statusData.error || "Audio-Export fehlgeschlagen");
          } else {
            this.exportAudioLabel = `Rendere ${statusData.doneChunks || 0} / ${statusData.totalChunks || 0} Blöcke (${this.exportAudioPercent}%)`;
          }
        }
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Audio-Export fehlgeschlagen";
      } finally {
        this.exportAudioLoading = false;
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
      const data = await res.json();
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
          sceneState: this.sceneStateDraft || this.activeSession.sceneState || "",
          gmNotes: this.gmNotesDraft || this.activeSession.gmNotes || "",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        await this.loadAll();
        this.notify(`Setup als Szene "${data.item.title}" gespeichert.`);
      }
    },
  }));
});
