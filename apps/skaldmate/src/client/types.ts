/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { AlpineInstance } from "@sleipnir/client";

export const WORKSHOP_STORAGE_KEY = "skaldmate_workshop_messages_v1";

export interface ModelOption {
  id: string;
  name: string;
  provider?: string;
  providerName?: string;
  type?: "text" | "image";
}

export interface ModelGroup {
  id: string;
  label: string;
  models: ModelOption[];
}

export interface TtsVoiceConfig {
  engine: "" | "browser" | "supertonic";
  voice: string;
  speed: number;
  pitch: number;
}

export interface TtsVoiceItem {
  id: string;
  name?: string;
  gender?: string;
}

export interface BrowserVoiceItem {
  uri: string;
  name: string;
  lang: string;
}

export interface PronunciationEntry {
  id: string;
  term: string;
  language: string;
  ipa: string;
  respelling: string;
  caseSensitive: boolean;
  scope: "global" | "session";
  scopeId?: string;
}

export interface PronunciationValidationResult {
  valid?: boolean;
  unknownPhonemes?: string[];
  message?: string;
  phonemeMapAvailable?: boolean;
}

export type ImageArchiveKind = "portrait" | "image" | "map";

export interface ImageArchiveEntry {
  fileName: string;
  kind: ImageArchiveKind;
  label?: string;
  prompt?: string;
  createdAt?: string;
}

export interface PersonaItem {
  id: string;
  name: string;
  role?: string;
  appearance?: string;
  traits?: string;
  background?: string;
  voiceGender?: string;
  ttsVoice?: TtsVoiceConfig;
  portraitFile?: string;
  gallery?: ImageArchiveEntry[];
  isDefault?: boolean;
}

export interface CharacterItem {
  id: string;
  name: string;
  role?: string;
  clan?: string;
  tags?: string[];
  inventory?: string[];
  appearance?: string;
  personality?: string;
  goals?: string;
  speechStyle?: string;
  greeting?: string;
  exampleDialogue?: string;
  relationships?: string;
  portraitPrompt?: string;
  voiceGender?: string;
  ttsVoice?: TtsVoiceConfig;
  modelId?: string;
  portraitFile?: string;
  gallery?: ImageArchiveEntry[];
  locationId?: string;
}

export interface LocationItem {
  id: string;
  name: string;
  parentId?: string;
  residentIds?: string[];
  connectedLocationIds?: string[];
  description?: string;
  atmosphere?: string;
  details?: string;
  openingMessage?: string;
  defaultSceneState?: string;
  imagePrompt?: string;
  imageFile?: string;
  mapPrompt?: string;
  mapFile?: string;
  gallery?: ImageArchiveEntry[];
}

export interface LocationTreeItem extends LocationItem {
  depth: number;
}

export interface GameMasterItem {
  id: string;
  name: string;
  style?: string;
  narrationFrequency?: "immer" | "dann_und_wann" | "nur_bei_aenderungen";
  systemPrompt?: string;
  voiceGender?: string;
  ttsVoice?: TtsVoiceConfig;
  modelId?: string;
  allowExtras?: boolean;
  allowLocations?: boolean;
}

export interface SceneTemplateItem {
  id: string;
  title: string;
  locationId: string;
  personaId?: string;
  characterIds?: string[];
  gameMasterId?: string;
  modelId?: string;
  imageModelId?: string;
  allowExtras?: boolean | null;
  allowLocations?: boolean | null;
  openingMessage?: string;
  storyTime?: string;
  sceneState?: string;
  inventory?: string[];
  gmNotes?: string;
}

export interface SessionMessage {
  id: string;
  kind: "user" | "narrator" | "character" | "image";
  speakerId?: string;
  speakerName: string;
  content: string;
  portraitFile?: string;
  imageFile?: string;
  imagePrompt?: string;
  createdAt?: string;
}

export interface SessionItem {
  id: string;
  title: string;
  locationId: string;
  personaId?: string;
  characterIds: string[];
  gameMasterId: string;
  modelId?: string;
  imageModelId?: string;
  allowExtras?: boolean | null;
  allowLocations?: boolean | null;
  storyTime?: string;
  sceneState?: string;
  inventory?: string[];
  variables?: Record<string, string>;
  gmNotes?: string;
  resolvedContext?: string;
  compressedSummary?: string;
  compressedUntilIndex?: number;
  messages: SessionMessage[];
  sessionLocations?: LocationItem[];
  sessionCharacters?: CharacterItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkshopMessage {
  role: "user" | "assistant";
  content: string;
  image?: string;
  toolsUsed?: string[];
}

export interface AudioExportMeta {
  available?: boolean;
  fileName?: string;
  contentType?: string;
  createdAt?: string;
}

export interface PersistChain<T> {
  using: (storage: Storage) => { as: (key: string) => T };
  as: (key: string) => T;
}

export interface SkaldAlpineInstance extends AlpineInstance {
  $persist: <T>(initial: T) => PersistChain<T>;
}

export interface SkaldAlpineMagics {
  $nextTick: (cb: () => void) => void;
  $watch: <T>(expr: string, cb: (value: T) => void) => void;
}

export interface DatasetEvent {
  currentTarget?: { dataset?: Record<string, string | undefined> } | null;
  stopPropagation?: () => void;
}

export type VoiceFormTarget =
  | {
    name?: string;
    voiceGender?: string;
    ttsVoice?: TtsVoiceConfig;
  }
  | null
  | undefined;

// Full Skaldmate Alpine Store contract (state + all module methods)
export interface SkaldStore extends SkaldAlpineMagics {
  mobileMenuOpen: boolean;
  sidebarTab: string;
  viewMode: string;
  editorType: string;
  persistedSessionId: string;
  persistedEditorId: string;
  error?: string;

  textModels: ModelOption[];
  imageModels: ModelOption[];
  personas: PersonaItem[];
  characters: CharacterItem[];
  locations: LocationItem[];
  gameMasters: GameMasterItem[];
  scenes: SceneTemplateItem[];
  sessions: SessionItem[];
  activeSession: SessionItem | null;

  showNotesPanel: boolean;
  headerHidden: boolean;
  lastThreadScrollTop: number;
  headerToggleAt: number;
  showHelpModal: boolean;
  showSettingsModal: boolean;
  chatFontSize: string;
  ttsVoiceFemale: string;
  ttsVoiceMale: string;
  ttsRate: number;
  ttsEngine: string;
  ttsSupertonicAvailable: boolean;
  ttsSupertonicVoices: TtsVoiceItem[];
  ttsSupertonicFemale: string;
  ttsSupertonicMale: string;
  pronunciationEntries: PronunciationEntry[];
  pronunciationScope: "global" | "session";
  pronunciationStatus: string;
  pronunciationValidation: Record<string, PronunciationValidationResult>;
  ttsStopOnHide: boolean;
  ttsPaused: boolean;
  ttsAudioCtx: AudioContext | null;
  ttsAudioSource: AudioBufferSourceNode | null;
  ttsAudioResolve: (() => void) | null;
  ttsAudioDeviceDirty: boolean;
  ttsBufferCache: Map<string, ArrayBuffer>;
  ttsBufferInflight: Map<string, Promise<ArrayBuffer>>;
  ttsPlaybackActive: boolean;
  ttsAbortController: AbortController | null;
  availableVoices: BrowserVoiceItem[];
  showCloneModal: boolean;
  cloneLoading: boolean;
  exportAudioLoading: boolean;
  exportAudioPercent: number;
  exportAudioLabel: string;
  latestAudioExport: AudioExportMeta | null;
  cloneForm: { title: string; includeHistory: boolean };
  showWorkshop: boolean;
  workshopWidth: number;
  workshopResizing: boolean;
  workshopMessages: WorkshopMessage[];
  workshopInput: string;
  workshopAttachedImage: string | null;
  workshopLoading: boolean;
  workshopModelId: string;
  showWorkshopPrompt: boolean;
  workshopDefaultPrompt: string;
  workshopSystemPrompt: string | null;
  sessionTitleDraft: string;
  sessionGameMasterIdDraft: string;
  sessionModelIdDraft: string;
  sessionImageModelIdDraft: string;
  sessionAllowExtrasDraft: string;
  sessionAllowLocationsDraft: string;
  sessionPromptPreview: string;
  sessionPromptLoading: boolean;
  editingMessageId: string;
  editingMessageContent: string;
  openMessageMenuId: string;
  speakingMessageId: string;
  speechNextTimer: ReturnType<typeof setTimeout> | null;
  storyTimeDraft: string;
  sceneStateDraft: string;
  gmNotesDraft: string;
  newInventoryItem: string;
  compressedSummaryDraft: string;
  creatingSession: boolean;
  chatInput: string;
  turnLoading: boolean;
  imageLoading: boolean;
  pullStartY: number;
  pullDistance: number;
  pullSyncing: boolean;
  freshMessageDelays: Record<string, number>;
  freshMessageTimer: ReturnType<typeof setTimeout> | null;
  portraitLoading: boolean;
  personaPortraitLoading: boolean;
  locationImageLoading: boolean;
  locationMapLoading: boolean;
  locationElaborateLoading: boolean;
  showLocationMediaModal: boolean;
  locationMediaTab: "map" | "image";

  newSessionForm: {
    title: string;
    locationId: string;
    personaId: string;
    characterIds: string[];
    gameMasterId: string;
    modelId: string;
    imageModelId: string;
    allowExtrasMode: string;
    allowLocationsMode: string;
    storyTime: string;
    openingMessage: string;
  };

  charForm: {
    id: string;
    name: string;
    role: string;
    clan: string;
    tags: string[];
    inventory?: string[];
    appearance: string;
    personality: string;
    goals: string;
    speechStyle: string;
    greeting: string;
    exampleDialogue: string;
    relationships: string;
    portraitPrompt: string;
    voiceGender: string;
    ttsVoice: TtsVoiceConfig;
    modelId: string;
    portraitFile: string;
    gallery: ImageArchiveEntry[];
  };
  selectedCharTag: string;
  charTagInput: string;
  charInventoryInput: string;
  sceneInventoryInput: string;

  personaForm: {
    id: string;
    name: string;
    role: string;
    appearance: string;
    traits: string;
    background: string;
    voiceGender: string;
    ttsVoice: TtsVoiceConfig;
    portraitFile: string;
    gallery: ImageArchiveEntry[];
    isDefault: boolean;
  };

  locationForm: {
    id: string;
    name: string;
    parentId: string;
    residentIds: string[];
    connectedLocationIds: string[];
    description: string;
    atmosphere: string;
    details: string;
    openingMessage: string;
    defaultSceneState: string;
    imagePrompt: string;
    imageFile: string;
    mapPrompt: string;
    mapFile: string;
    gallery: ImageArchiveEntry[];
  };
  lightboxImage: {
    entityType: "characters" | "personas" | "locations";
    entityId: string;
    fileName: string;
    kind: ImageArchiveKind;
    label?: string;
  } | null;

  gmForm: {
    id: string;
    name: string;
    style: string;
    narrationFrequency: "immer" | "dann_und_wann" | "nur_bei_aenderungen";
    systemPrompt: string;
    voiceGender: string;
    ttsVoice: TtsVoiceConfig;
    modelId: string;
    allowExtras?: boolean;
    allowLocations?: boolean;
  };

  sceneForm: {
    id: string;
    title: string;
    locationId: string;
    personaId: string;
    characterIds: string[];
    gameMasterId: string;
    modelId: string;
    imageModelId: string;
    allowExtrasMode: string;
    allowLocationsMode: string;
    openingMessage: string;
    storyTime: string;
    sceneState: string;
    inventory?: string[];
    gmNotes: string;
  };
  sceneStartLoading: boolean;
  copiedId: string;

  // State & Navigation methods
  groupModelsByProvider(models: ModelOption[]): ModelGroup[];
  readonly textModelGroups: ModelGroup[];
  readonly imageModelGroups: ModelGroup[];
  copyEntityId(id: string): Promise<void>;
  init(): Promise<void>;
  restorePersistedState(): void;
  loadAll(): Promise<void>;
  openMobileMenu(): void;
  closeMobileMenu(): void;
  setTabSessions(): void;
  setTabScenes(): void;
  setTabCharacters(): void;
  setTabPersonas(): void;
  setTabLocations(): void;
  setTabGameMasters(): void;
  scrollSidebarTabs(direction: number): void;
  scrollSidebarTabsWheel(event: WheelEvent): void;
  setupSidebarTabDrag(): void;
  readonly allSessionLocations: LocationItem[];
  readonly activeLocationName: string;
  readonly headerTitle: string;
  readonly activeLocation: LocationItem | null;
  readonly activePersonaName: string;
  readonly activeGameMasterName: string;
  openLocationMediaModal(preferredTab?: "map" | "image"): void;
  closeLocationMediaModal(): void;
  readonly activeCast: CharacterItem[];
  readonly activeResidents: CharacterItem[];
  buildLocationTree(list: LocationItem[]): LocationTreeItem[];
  readonly locationTree: LocationTreeItem[];
  readonly sessionLocationTree: LocationTreeItem[];
  readonly availableCharacterTags: { tag: string; count: number }[];
  readonly filteredCharacters: CharacterItem[];
  readonly suggestedCharTags: { tag: string; count: number }[];
  isNsfwCharTag(tag: string): boolean;
  toggleCharTagFilter(tag: string): void;
  clearCharTagFilter(): void;
  addCharTag(rawTag: string): void;
  addCharTagFromInput(): void;
  handleCharTagKeydown(event: KeyboardEvent): void;
  removeCharTag(tag: string): void;
  mergeInventoryItems(existing: string[] | undefined, rawInput: string): string[];
  addCharInventoryFromInput(): void;
  handleCharInventoryKeydown(event: KeyboardEvent): void;
  removeCharInventory(item: string): void;
  addSceneInventoryFromInput(): void;
  handleSceneInventoryKeydown(event: KeyboardEvent): void;
  removeSceneInventory(item: string): void;
  openNewSession(): void;
  goHome(): void;
  reloadApp(): Promise<void>;
  closeChat(): void;
  readonly chatFontSizeClass: string;
  setChatFontSize(size: string): void;
  notify(message: string, level?: string, timeout?: number): void;
  openHelpModal(): void;
  closeHelpModal(): void;

  // TTS methods
  isLocalTtsEngine(): boolean;
  isActiveLocalTtsAvailable(): boolean;
  openSettingsModal(): void;
  setTtsStopOnHide(enabled: boolean): void;
  refreshSupertonicStatus(): Promise<void>;
  setTtsEngine(engine: string): void;
  loadPronunciationEntries(): Promise<void>;
  addPronunciationEntry(): void;
  removePronunciationEntry(id: string): void;
  savePronunciationEntries(): Promise<void>;
  lookupPronunciationIpa(entry: PronunciationEntry): Promise<void>;
  validatePronunciationEntry(entry: PronunciationEntry): Promise<void>;
  previewPronunciationEntry(entry: PronunciationEntry): Promise<void>;
  setSupertonicVoice(gender: "female" | "male", voiceId: string): void;
  closeSettingsModal(): void;
  refreshTtsVoices(): void;
  setTtsVoice(gender: "female" | "male", voiceUri: string): void;
  setTtsRate(rate: number): void;
  resolveMessageVoiceGender(msg: SessionMessage | null): string;
  pickGermanVoice(voices: SpeechSynthesisVoice[], gender: string): { voice: SpeechSynthesisVoice | null; matchedGender: boolean };
  stopSpeaking(): void;
  togglePauseSpeaking(): Promise<void>;
  isSceneStateMessage(msg: SessionMessage | null | undefined): boolean;
  isSpeakableMessage(msg: SessionMessage | null | undefined): boolean;
  findNextSpeakableMessage(afterMsgId: string): SessionMessage | null;
  toggleSpeakMessage(msg: SessionMessage): void;
  unlockTtsAudioContext(): AudioContext | null;
  resetTtsAudioOutput(): void;
  resolveSupertonicVoiceSlot(msg: SessionMessage | null, gender: string): { voice: string; speedFactor: number };
  splitTtsChunks(text: string, maxWords?: number, maxChars?: number): string[];
  setTtsCacheBuffer(key: string, arrayBuf: ArrayBuffer): void;
  fetchLocalTtsRawBytes(
    engine: string,
    text: string,
    voice: string,
    speed: number,
    applyLexicon?: boolean,
    priority?: "high" | "low",
    signal?: AbortSignal,
  ): Promise<ArrayBuffer>;
  fetchLocalTtsAudioBuffer(
    ctx: AudioContext,
    engine: string,
    text: string,
    voice: string,
    speed: number,
    signal?: AbortSignal,
  ): Promise<AudioBuffer>;
  resolveLocalVoiceForEngine(engine: string, msg: SessionMessage | null, gender: string): { voice: string; speedFactor: number };
  normalizeTtsVoiceConfig(raw: unknown): TtsVoiceConfig;
  getVoiceSelectValue(form: VoiceFormTarget): string;
  setVoiceSelectValue(form: VoiceFormTarget, rawValue: string): void;
  getFormVoiceParam(form: VoiceFormTarget, field: "speed" | "pitch"): number;
  setFormVoiceParam(form: VoiceFormTarget, field: "speed" | "pitch", rawVal: string | number): void;
  formatTtsRate(rawVal: unknown): string;
  getActiveSessionVariableList(): Array<{ key: string; value: string }>;
  getLatestAudioExportUrl(): string;
  resolveMessageTtsConfig(msg: SessionMessage | null): TtsVoiceConfig;
  previewFormVoice(form: VoiceFormTarget): void;
  speakViaLocalEngine(
    engine: string,
    text: string,
    gender: string,
    messageId?: string,
    msg?: SessionMessage | null,
    overrideCfg?: TtsVoiceConfig | null,
  ): Promise<void>;
  speakViaBrowser(
    cleanText: string,
    gender: string,
    explicitVoiceUri?: string,
    rate?: number,
    pitch?: number,
    messageId?: string,
  ): void;
  speakMessage(msg: SessionMessage): void;
  previewTtsVoice(gender: "female" | "male"): void;
  refreshLatestAudioExport(): Promise<void>;
  exportSessionAudio(): Promise<void>;

  // Chat & Session methods
  isCharSelectedForNew(id: string): boolean;
  toggleNewSessionChar(event: DatasetEvent): void;
  createSession(event?: Event): Promise<void>;
  selectSession(event: DatasetEvent): void;
  openCloneModal(): void;
  closeCloneModal(): void;
  submitCloneSession(event?: Event): Promise<void>;
  deleteActiveSession(): Promise<void>;
  getChatScrollContainer(): HTMLElement | null;
  onThreadScroll(event: Event): void;
  scrollToBottom(): void;
  scrollToMessageStart(messageId?: string): void;
  markFreshMessages(addedMessages: SessionMessage[]): void;
  isFreshMessage(messageId: string): boolean;
  messageGroupClass(messageId: string): string;
  freshMessageStyle(messageId: string): string;
  resizeTextarea(el: HTMLElement | null): void;
  shouldSubmitOnEnter(event: KeyboardEvent): boolean;
  autoResizeChatInput(event?: Event): void;
  handleChatKeydown(event: KeyboardEvent): void;
  toggleMessageMenu(messageId: string, event?: Event): void;
  closeMessageMenu(): void;
  startEditMessage(msg: SessionMessage, event?: Event): void;
  cancelEditMessage(): void;
  saveEditedMessage(): Promise<void>;
  deleteChatMessage(messageId: string, fromHere?: boolean): Promise<void>;
  sendTurn(event?: Event): Promise<void>;
  continueScene(): Promise<void>;
  nudgeCharacter(event: DatasetEvent): Promise<void>;
  addCharacterToActiveSession(event: DatasetEvent): Promise<void>;
  executeTurn(payload: { message?: string; forceCharacterId?: string }): Promise<void>;
  generateSceneImage(): Promise<void>;
  toggleNotesPanel(): void;
  loadSessionPromptPreview(): Promise<void>;
  formatChatText(raw: string): string;
  onThreadTouchStart(event: TouchEvent): void;
  onThreadTouchMove(event: TouchEvent): void;
  onThreadTouchEnd(): Promise<void>;
  syncActiveSession(): Promise<void>;
  saveSceneState(): Promise<void>;
  addInventoryItem(event?: Event): Promise<void>;
  removeInventoryItem(event: DatasetEvent): Promise<void>;
  changeSessionLocation(event: Event): Promise<void>;
  exportSessionToNotemate(): Promise<void>;
  saveActiveSessionAsScene(): Promise<void>;

  // Workshop methods
  autoResizeWorkshopInput(event?: Event): void;
  handleWorkshopKeydown(event: KeyboardEvent): void;
  readonly workshopAsideStyle: string;
  startWorkshopResize(event: MouseEvent): void;
  resetWorkshopWidth(): void;
  toggleWorkshop(): void;
  persistWorkshopMessages(): void;
  clearWorkshop(): void;
  toggleWorkshopPrompt(): void;
  saveWorkshopPrompt(): void;
  resetWorkshopPrompt(): void;
  onWorkshopDragOver(event: DragEvent): void;
  handleWorkshopFileSelect(event: Event): void;
  handleWorkshopPaste(event: ClipboardEvent): void;
  handleWorkshopDrop(event: DragEvent): void;
  clearWorkshopAttachedImage(): void;
  processWorkshopImageFile(file: File): void;
  sendWorkshop(event?: Event): Promise<void>;

  // Entity CRUD methods
  closeEditor(): void;
  newCharacterForm(): void;
  editCharacterItem(event: DatasetEvent): void;
  saveCharacterForm(event?: Event): Promise<void>;
  deleteEntityWithGuard(url: string, confirmMessage: string): Promise<void>;
  deleteCharacterForm(): Promise<void>;
  generatePortrait(): Promise<void>;
  deletePortrait(): Promise<void>;
  newPersonaForm(): void;
  editPersonaItem(event: DatasetEvent): void;
  savePersonaForm(event?: Event): Promise<void>;
  generatePersonaPortrait(): Promise<void>;
  deletePersonaPortrait(): Promise<void>;
  deletePersonaForm(): Promise<void>;
  newLocationForm(): void;
  editLocationItem(event: DatasetEvent): void;
  isResidentSelected(charId: string): boolean;
  toggleLocationResident(event: DatasetEvent): void;
  isLocationPortalSelected(locId: string): boolean;
  toggleLocationPortal(event: DatasetEvent): void;
  saveLocationForm(event?: Event): Promise<void>;
  generateLocationImage(): Promise<void>;
  generateLocationMap(): Promise<void>;
  uploadEntityImage(
    entityType: "characters" | "personas" | "locations",
    entityId: string,
    kind: ImageArchiveKind,
    event: Event,
  ): Promise<void>;
  activateEntityImage(
    entityType: "characters" | "personas" | "locations",
    entityId: string,
    fileName: string,
    kind?: ImageArchiveKind,
  ): Promise<void>;
  deleteEntityImage(
    entityType: "characters" | "personas" | "locations",
    entityId: string,
    fileName: string,
  ): Promise<void>;
  openImageLightbox(
    entityType: "characters" | "personas" | "locations",
    entityId: string,
    fileName: string,
    kind: ImageArchiveKind,
    label?: string,
  ): void;
  closeImageLightbox(): void;
  elaborateLocationMap(): Promise<void>;
  deleteLocationForm(): Promise<void>;
  newGmForm(): void;
  editGmItem(event: DatasetEvent): void;
  saveGmForm(event?: Event): Promise<void>;
  deleteGmForm(): Promise<void>;
  newSceneForm(): void;
  editSceneItem(event: DatasetEvent): void;
  isSceneCharSelected(charId: string): boolean;
  toggleSceneChar(event: DatasetEvent): void;
  saveSceneForm(event?: Event): Promise<void>;
  deleteSceneForm(): Promise<void>;
  startChatFromScene(event: DatasetEvent): Promise<void>;
  startChatFromSceneForm(): Promise<void>;
  saveNewSessionAsScene(): Promise<void>;
}

export function loadWorkshopMessages(): WorkshopMessage[] {
  try {
    const raw = localStorage.getItem(WORKSHOP_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is WorkshopMessage =>
        Boolean(m) &&
        typeof m === "object" &&
        ((m as WorkshopMessage).role === "user" || (m as WorkshopMessage).role === "assistant") &&
        typeof (m as WorkshopMessage).content === "string",
    );
  } catch {
    return [];
  }
}

export function allowExtrasToMode(val?: boolean | null): string {
  if (val === true) return "true";
  if (val === false) return "false";
  return "";
}

export function modeToAllowExtras(mode: string): boolean | null {
  if (mode === "true") return true;
  if (mode === "false") return false;
  return null;
}

/**
 * Merges property descriptors (preserving getters) onto a target object.
 */
export function mergeDescriptors<T extends object>(target: T, ...sources: object[]): T {
  for (const src of sources) {
    Object.defineProperties(target, Object.getOwnPropertyDescriptors(src));
  }
  return target;
}
