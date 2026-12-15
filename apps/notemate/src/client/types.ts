/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { MarkdownEditorController } from "@sleipnir/client";

import type { AlpineInstance } from "@sleipnir/client";

export interface TreeNode {
  type: "file" | "directory";
  name: string;
  path: string;
  tags?: string[];
  children?: TreeNode[];
}

export interface VisibleTreeNode extends TreeNode {
  depth: number;
}

export interface TagCount {
  tag: string;
  count: number;
}

export interface SearchResult {
  path: string;
  title?: string;
  snippet?: string;
  tags?: string[];
}

export interface KanbanBoardSummary {
  id: string;
  title: string;
}

export interface KanbanCard {
  id: string;
  title: string;
  column: string;
  dueDate?: string | null;
  recurrence?: string | null;
  tags?: string[];
  description?: string;
  order?: number;
}

export interface CollectionField {
  key: string;
  label: string;
  type: "string" | "date" | "datetime" | "currency" | "number" | "integer" | "list-of-x";
  itemType?: string;
  unit?: string;
  required?: boolean;
}

export interface CollectionSummary {
  id: string;
  title: string;
  description?: string;
}

export interface CollectionEntry {
  id: string;
  data: Record<string, unknown>;
  createdAt?: string;
}

export interface SpeakSegment {
  speaker: string;
  gender: string;
  text: string;
}

export interface PersistChain<T> {
  using: (storage: Storage) => { as: (key: string) => T };
  as: (key: string) => T;
}

export interface NotemateAlpineInstance extends AlpineInstance {
  $persist: <T>(initial: T) => PersistChain<T>;
}

export interface NotemateAlpineMagics {
  $nextTick: (cb: () => void) => void;
  $watch: (prop: string, cb: (value: unknown) => void) => void;
}

export interface MailAccountStatusItem {
  account: "ionos" | "gmail";
  configured: boolean;
  label: string;
  details: string;
}

export interface MailSummaryItem {
  id: string;
  account: "ionos" | "gmail";
  folder: string;
  threadId?: string;
  messageId?: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  unread: boolean;
  hasAttachments: boolean;
}

export interface MailChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolsUsed?: string[];
}

export interface MailAiModelGroupItem {
  id: string;
  label: string;
  models: Array<{ id: string; name: string }>;
}

export interface MailDetailItem extends MailSummaryItem {
  cc?: string;
  inReplyTo?: string;
  references?: string[];
  textBody: string;
  htmlBody: string;
}

export interface NotemateStore extends NotemateAlpineMagics {
  appMode: string;
  viewMode: string;
  expandedFolders: string[];
  activePath: string;
  activeKanbanBoardId: string;

  tree: TreeNode[];
  notePath: string;
  noteTitle: string;
  noteContent: string;
  noteUpdatedAt: string | number | null;
  noteTags: string[];
  isDirty: boolean;

  allTags: TagCount[];
  selectedTag: string;
  showTagPicker: boolean;

  nsfwUnlocked: boolean;
  nsfwHiddenCount: number;
  nsfwModalOpen: boolean;
  pendingNsfwPath: string;

  moveModalOpen: boolean;
  moveSourcePath: string;
  moveTargetFolder: string;

  kanbanBoards: KanbanBoardSummary[];
  kanbanBoardTitle: string;
  kanbanColumns: string[];
  kanbanCards: KanbanCard[];
  kanbanHiddenCount: number;
  kanbanQuery: string;
  kanbanTagFilter: string;
  activeKanbanColumn: string;
  draggedCardId: string;
  dragOverColumn: string;
  kanbanCardModalOpen: boolean;
  kanbanEditingCardId: string;
  kanbanCardFormTitle: string;
  kanbanCardFormColumn: string;
  kanbanCardFormDueDate: string;
  kanbanCardFormRecurrence: string;
  kanbanCardRecurrencePickerOpen: boolean;
  kanbanCardFormTags: string;
  kanbanCardFormDescription: string;
  kanbanCardInitialSnapshot: string;

  recipeBaseServings: number | null;
  recipeCurrentServings: number | string | null;

  collectionsList: CollectionSummary[];
  activeCollectionId: string;
  activeCollectionTitle: string;
  activeCollectionDescription: string;
  activeCollectionFields: CollectionField[];
  collectionEntries: CollectionEntry[];
  collectionQuery: string;
  collectionSortBy: string;
  collectionSortDir: "asc" | "desc";
  collectionEntryModalOpen: boolean;
  collectionEditingEntryId: string;
  collectionEntryForm: Record<string, string>;
  collectionSchemaModalOpen: boolean;
  collectionSchemaEditMode: boolean;
  collectionSchemaTitle: string;
  collectionSchemaDescription: string;
  collectionSchemaFields: CollectionField[];
  collectionFormError: string;

  readonly currentNote: {
    path: string;
    title: string;
    content: string;
    updatedAt: string | number | null;
    dirty: boolean;
  };
  mobileMenuOpen: boolean;
  isLoading: boolean;
  isSaving: boolean;
  isSpeakingNote: boolean;
  speechQueueTimer: ReturnType<typeof setTimeout> | null;
  toastMessage: string | null;
  toastTimeout: ReturnType<typeof setTimeout> | null;

  searchQuery: string;
  searchResults: SearchResult[];
  isSearching: boolean;

  init(): Promise<void>;
  showToast(message: string, duration?: number): void;
  refreshTree(): Promise<void>;
  openNsfwUnlockModal(targetPath?: string): void;
  closeNsfwModal(): void;
  confirmUnlockNsfw(): Promise<void>;
  lockNsfw(): Promise<void>;
  refreshTags(): Promise<void>;
  readonly activeFilterTags: TagCount[];
  readonly availableTagsToAdd: TagCount[];
  isNsfwTag(tag: string): boolean;
  hasNsfwTag(tags: string[]): boolean;
  toggleTagFilter(tag: string): void;
  clearTagFilter(): void;
  addNoteTag(tag: string): Promise<void>;
  removeNoteTag(tag: string): Promise<void>;
  updateNoteTags(nextTags: string[]): Promise<void>;
  findFirstFile(nodes: TreeNode[]): TreeNode | null;
  isFolderExpanded(folderPath: string): boolean;
  toggleFolder(folderPath: string): void;
  selectTreeItem(item: TreeNode): void;
  selectSearchResult(path: string): void;
  readonly visibleTreeItems: VisibleTreeNode[];
  loadNote(path: string, checkDirty?: boolean): Promise<boolean>;
  markDirty(): void;
  copyNoteLink(): Promise<void>;
  openPrintView(): void;
  saveCurrentNote(): Promise<void>;
  createNewNote(parentDir?: string, event?: Event | null): Promise<void>;
  createNewFolder(parentDir?: string): Promise<void>;
  deleteItem(path: string, isDirectory?: boolean, event?: Event | null): Promise<void>;
  renameItem(oldPath: string, event?: Event | null): Promise<void>;
  readonly availableMoveFolders: string[];
  openMoveModal(path: string, event?: Event | null): void;
  closeMoveModal(): void;
  confirmMoveItem(): Promise<void>;
  initNoteEditor(el: HTMLElement): void;
  handlePaste(event: ClipboardEvent, editor?: MarkdownEditorController): void;
  handleDrop(event: DragEvent, editor?: MarkdownEditorController): void;
  uploadAndInsertImage(file: File, target: MarkdownEditorController | HTMLTextAreaElement | null): void;
  insertTextAtCursor(target: MarkdownEditorController | HTMLTextAreaElement | null, text: string): void;
  performSearch(): Promise<void>;
  clearSearch(): void;
  onSearchKeydown(event: KeyboardEvent): void;
  detectRecipe(content: string): void;
  incrementServings(): void;
  decrementServings(): void;
  resetServings(): void;
  formatNumber(val: number): string;
  scaleQuantityString(str: string, multiplier: number): string;
  scaleIngredientsTable(content: string, multiplier: number): string;
  readonly renderedMarkdown: string;
  enableTaskCheckboxes(html: string): string;
  toggleMarkdownTask(markdown: string, targetIndex: number): string;
  handlePreviewClick(event: MouseEvent): Promise<void>;
  renderMarkdown(content: string, servings?: number | string | null): string;
  readonly charCount: number;
  readonly wordCount: number;
  formatDate(timestamp: string | number | null): string;
  switchAppMode(mode: string): Promise<void>;

  // Kanban
  refreshKanban(): Promise<void>;
  loadKanbanBoards(): Promise<void>;
  loadKanbanBoard(boardId: string): Promise<void>;
  readonly kanbanBoardTags: string[];
  getKanbanColumnCards(column: string): KanbanCard[];
  toggleKanbanTagFilter(tag: string): void;
  createKanbanBoard(): Promise<void>;
  getKanbanCardSnapshot(): string;
  kanbanRecurrenceLabel(recurrence: string): string;
  isKanbanCardDirty(): boolean;
  openKanbanCardModal(card?: KanbanCard | null, defaultColumn?: string): void;
  closeKanbanCardModal(): void;
  saveKanbanCard(): Promise<void>;
  moveKanbanCard(cardId: string, targetColumn: string): Promise<void>;
  deleteKanbanCard(cardId: string): Promise<void>;
  handleKanbanDragStart(card: KanbanCard, event: DragEvent): void;
  handleKanbanDragEnd(): void;
  handleKanbanDragOver(col: string, event: DragEvent): void;
  handleKanbanDragLeave(col: string): void;
  handleKanbanDrop(targetColumn: string, event: DragEvent): Promise<void>;
  isKanbanCardOverdue(card: KanbanCard): boolean;
  renderKanbanMarkdown(text: string): string;
  handleKanbanBodyClick(event: MouseEvent, card?: KanbanCard | null): Promise<void>;

  // TTS
  parseNoteVoices(raw: string): { voiceMap: Record<string, string>; body: string };
  cleanSpeakText(text: string): string;
  buildSpeakSegments(raw: string): SpeakSegment[];
  pickGermanVoice(voices: SpeechSynthesisVoice[], gender: string): { voice: SpeechSynthesisVoice | null; matchedGender: boolean };
  stopSpeakingNote(): void;
  toggleSpeakNote(): void;

  // Collections
  refreshCollections(): Promise<void>;
  loadCollection(id: string): Promise<void>;
  sortCollectionBy(fieldKey: string): Promise<void>;
  formatCollectionCell(entry: CollectionEntry, field: CollectionField): string;
  getCollectionFieldValue(key: string): string;
  setCollectionFieldValue(key: string, value: string): void;
  updateSchemaField(idx: number, prop: keyof CollectionField, value: unknown): void;
  openCollectionEntryModal(entry: CollectionEntry | null): void;
  closeCollectionEntryModal(): void;
  saveCollectionEntry(): Promise<void>;
  deleteCollectionEntry(entryId: string): Promise<void>;
  openCollectionSchemaModal(editMode: boolean): void;
  closeCollectionSchemaModal(): void;
  addSchemaField(): void;
  removeSchemaField(idx: number): void;
  syncSchemaFieldKey(idx: number): void;
  saveCollectionSchema(): Promise<void>;

  // Mail
  mailAccount: "ionos" | "gmail";
  mailAccountsStatus: MailAccountStatusItem[];
  mailGoogleClientId: string;
  mailGoogleLoading: boolean;
  mailGmailToken: string;
  mailQuery: string;
  mailMessages: MailSummaryItem[];
  mailSelected: MailDetailItem | null;
  mailViewMode: "edit" | "split" | "preview";
  mailReadFormat: "html" | "text";
  mailTo: string;
  mailCc: string;
  mailSubject: string;
  mailBody: string;
  mailReplyToId: string;
  mailReplyToSubject: string;
  mailRenderedHtml: string;
  mailSearchLoading: boolean;
  mailReadLoading: boolean;
  mailFormatting: boolean;
  mailSending: boolean;
  mailActionLoading: boolean;
  mailShowComposer: boolean;
  mailMobilePane: "list" | "detail";
  mailHeadersExpanded: boolean;
  mailPastedImages: Record<string, string>;
  mailPasteCounter: number;
  mailChatOpen: boolean;
  mailEditorSplitPercent: number;
  mailChatModels: MailAiModelGroupItem[];
  mailChatModelId: string;
  mailChatMessages: MailChatMessageItem[];
  mailChatInput: string;
  mailChatLoading: boolean;
  _mailMermaidTimer: ReturnType<typeof setTimeout> | null;

  refreshMailStatus(): Promise<void>;
  switchMailAccount(account: "ionos" | "gmail"): Promise<void>;
  onMailSearchSubmit(event?: Event): void;
  searchMails(): Promise<void>;
  openMail(id: string): Promise<void>;
  setMailReadFormat(mode: "html" | "text"): void;
  showMailReadHtml(): void;
  showMailReadText(): void;
  getMailHasHtml(): boolean;
  isMailReadHtml(): boolean;
  isMailReadText(): boolean;
  getMailHtmlTabClass(): string;
  getMailTextTabClass(): string;
  showMailReader(): boolean;
  showMailComposerPane(): boolean;
  getMailHtmlBody(): string;
  getMailTextBody(): string;
  isMailGmail(): boolean;
  getMailQueueLabel(): string;
  runMailMarkRead(): Promise<void>;
  runMailArchive(): Promise<void>;
  runMailScanmateQueue(): Promise<void>;
  runMailDelete(): Promise<void>;
  startNewMail(): void;
  replyToSelectedMail(): void;
  cancelMailReply(): void;
  onMailBodyInput(): void;
  onMailPaste(event: ClipboardEvent, editor?: MarkdownEditorController): Promise<void>;
  initMailEditor(el: HTMLElement): void;
  updateMailPreview(): void;
  renderMailMermaidDiagrams(): Promise<void>;
  formatMailDraft(): Promise<void>;
  sendMail(): Promise<void>;
  connectGmail(): Promise<void>;
  disconnectGmail(): Promise<void>;
  runMailAction(action: "delete" | "markRead" | "archive" | "scanmateQueue"): Promise<void>;
  toggleMailChat(): void;
  getMailChatPaneStyle(): string;
  getMailChatToggleClass(): string;
  isMailChatUser(role: string): boolean;
  isMailChatAssistant(role: string): boolean;
  hasMailChatTools(item: MailChatMessageItem): boolean;
  formatMailChatTools(item: MailChatMessageItem): string;
  startMailSplitDrag(event: MouseEvent | TouchEvent): void;
  loadMailAiModels(): Promise<void>;
  onMailChatSubmit(event?: Event): void;
  onMailChatKeydown(event: KeyboardEvent): void;
  sendMailChat(): Promise<void>;
  clearMailChat(): void;
  getMailAccountLabel(): string;
  openMailMobileList(): void;
  getMailAsideClass(): string;
  getMailSectionClass(): string;
  showMailEditorPane(): boolean;
  showMailPreviewPane(): boolean;
  showMailAiPane(): boolean;
  showMailHeaderFields(): boolean;
  toggleMailHeadersExpanded(): void;
  setMailViewMode(mode: "edit" | "split" | "preview"): void;
  getMailHeaderSummary(): string;
}

export function mergeDescriptors<T extends object>(target: T, ...sources: object[]): T {
  for (const src of sources) {
    Object.defineProperties(target, Object.getOwnPropertyDescriptors(src));
  }
  return target;
}
