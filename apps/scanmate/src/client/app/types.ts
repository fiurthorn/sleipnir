/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { PendingScanItem, ScanDocument, ScanPage, TreeItem } from "../types.ts";

export interface ScanAppMetadata {
  title: string;
  category: string;
  date: string;
  sender: string;
  recipient: string;
  totalAmount: number | null;
  dueDate: string;
  tags: string[];
  tagInput: string;
  summary: string;
  ocrText: string;
  targetPath?: string;
}

export interface ScanEditForm {
  id: string;
  title: string;
  category: string;
  date: string;
  sender: string;
  recipient: string;
  totalAmount: string;
  dueDate: string;
  tagsText: string;
  summary: string;
  ocrText: string;
  targetPath: string;
}

export interface ScanAppStore {
  activeTab: string;
  mobileMenuOpen: boolean;
  pages: ScanPage[];
  isAnalyzing: boolean;
  isSaving: boolean;
  expandedFolders: string[];
  persistedDocId: string;
  selectedTag: string;
  onlyUnreviewed: boolean;
  showInactive: boolean;
  previewError: boolean;
  deeplinkCopied: boolean;
  readonly activeDoc: ScanDocument | null;
  readonly isLoading: boolean;
  searchQuery: string;
  metadata: ScanAppMetadata;
  queueLabel: string;
  pendingScans: PendingScanItem[];
  isClearingQueue: boolean;
  editModalOpen: boolean;
  editSaving: boolean;
  editForm: ScanEditForm;

  formatAmount(val: unknown): string;
  formatDocDate(doc: ScanDocument | null | undefined): string;
  formatShortPath(path: string | undefined, maxLen?: number): string;
  getPdfUrl(doc: ScanDocument | null | undefined): string;
  getPreviewUrl(doc: ScanDocument | null | undefined): string;
  renderPdfIframe(doc: ScanDocument | null | undefined): string;
  getHeaderTitle(): string;
  init(): Promise<void>;
  loadFolders(): Promise<void>;
  loadModels(): Promise<void>;
  loadDocuments(): Promise<void>;
  filteredDocuments(): ScanDocument[];
  matchesSearchAndReview(doc: ScanDocument): boolean;
  readonly unreviewedCount: number;
  toggleUnreviewedFilter(): void;
  readonly inactiveCount: number;
  toggleInactiveFilter(): void;
  markDocumentReviewed(doc: ScanDocument): Promise<void>;
  toggleDocumentInactive(doc: ScanDocument): Promise<void>;
  readonly availableTags: { tag: string; count: number }[];
  toggleTagFilter(tag: string): void;
  clearTagFilter(): void;
  isFolderExpanded(folderPath: string): boolean;
  toggleFolder(folderPath: string): void;
  collapseAllFolders(): void;
  expandPathParents(folderPath: string | undefined): void;
  readonly hasTreeFilter: boolean;
  isTreeDirExpanded(folderPath: string): boolean;
  getDocDeeplinkUrl(doc: ScanDocument | null | undefined): string;
  syncDocUrl(doc: ScanDocument | null): void;
  copyDocDeeplink(doc: ScanDocument): Promise<void>;
  selectTreeItem(item: TreeItem): void;
  isTreeItemActive(item: TreeItem): boolean;
  getTreeItemStyle(item: TreeItem): string;
  isTagSelected(tag: string): boolean;
  readonly visibleTreeItems: TreeItem[];
  openNewScan(): void;
  resetMetadata(): void;
  openScannerForPage(pageIndex?: number): void;
  onPageCaptured(detail: { pageIndex: number; dataUrl: string }): void;
  removePage(idx: number): void;
  movePageUp(idx: number): void;
  movePageDown(idx: number): void;
  addTag(): void;
  removeTag(idx: number): void;
  runAiExtraction(): Promise<void>;
  saveCurrentDocument(): Promise<void>;
  loadPendingScans(): Promise<void>;
  queueCurrentScan(): Promise<void>;
  deletePendingScanItem(id: string): Promise<void>;
  clearAllPendingScans(): Promise<void>;
  renameFolderPrompt(oldPath: string): Promise<void>;
  moveDocumentPrompt(doc: ScanDocument): Promise<void>;
  openEditModal(doc: ScanDocument): void;
  closeEditModal(): void;
  getEditTagsList(): string[];
  isEditTagActive(tag: string): boolean;
  toggleEditTag(tag: string): void;
  saveEditedDoc(): Promise<void>;
  deleteDoc(doc: ScanDocument): Promise<void>;
}

/** Überträgt Methoden und Getter/Setter (Property Descriptors) verlustfrei auf das Zielobjekt. */
export function mergeDescriptors<T extends Record<string, unknown>>(
  target: T,
  ...sources: Record<string, unknown>[]
): T {
  for (const source of sources) {
    for (const key of Object.keys(source)) {
      const descriptor = Object.getOwnPropertyDescriptor(source, key);
      if (descriptor) {
        Object.defineProperty(target, key, descriptor);
      }
    }
  }
  return target;
}
