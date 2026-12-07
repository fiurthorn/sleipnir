/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { PendingScanItem, ScanAlpineInstance, ScanAlpineMagics, ScanDocument, ScanModelOption, ScanPage, TreeItem } from "./types.ts";

interface ScanAppMetadata {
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

interface ScanEditForm {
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

interface ScanAppStore {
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

export function registerScanApp(Alpine: ScanAlpineInstance): void {
  Alpine.data("scanApp", () => {
    const store: ScanAppStore & ThisType<ScanAppStore & ScanAlpineMagics> = {
      activeTab: Alpine.$persist("archive").using(sessionStorage).as("scanmate_tab_v1"),
      mobileMenuOpen: false,
      pages: [],
      isAnalyzing: false,
      isSaving: false,
      expandedFolders: Alpine.$persist<string[]>([]).using(sessionStorage).as("scanmate_expanded_v1"),
      persistedDocId: Alpine.$persist("").using(sessionStorage).as("scanmate_doc_id_v1"),
      selectedTag: "",
      onlyUnreviewed: false,
      showInactive: false,
      previewError: false,
      deeplinkCopied: false,

      get activeDoc(): ScanDocument | null {
        return Alpine.store("scanmate").activeDoc;
      },

      get isLoading(): boolean {
        return Alpine.store("scanmate").isLoading;
      },

      get searchQuery(): string {
        return Alpine.store("scanmate").searchQuery;
      },

      set searchQuery(val: string) {
        Alpine.store("scanmate").searchQuery = val;
      },

      formatAmount(val: unknown): string {
        return typeof val === "number" ? `${val.toFixed(2)} €` : "—";
      },

      formatDocDate(doc: ScanDocument | null | undefined): string {
        if (!doc) return "";
        return doc.date || (doc.createdAt ? doc.createdAt.split("T")[0] : "");
      },

      formatShortPath(path: string | undefined, maxLen = 44): string {
        const str = String(path || "");
        if (str.length <= maxLen) return str;
        const keepEnd = Math.min(17, Math.floor(maxLen * 0.4));
        const keepStart = maxLen - keepEnd - 1;
        return `${str.slice(0, keepStart)}…${str.slice(-keepEnd)}`;
      },

      getPdfUrl(doc: ScanDocument | null | undefined): string {
        return doc?.fileNamePdf ? `./api/pdf/${doc.fileNamePdf}` : "";
      },

      getPreviewUrl(doc: ScanDocument | null | undefined): string {
        return doc?.fileNamePdf ? `./api/preview/${doc.fileNamePdf}` : "";
      },

      renderPdfIframe(doc: ScanDocument | null | undefined): string {
        const url = this.getPdfUrl(doc);
        if (!url) return "";
        const safeUrl = url
          .replace(/&/g, "&amp;")
          .replace(/"/g, "&quot;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        return `<iframe src="${safeUrl}" class="w-full h-full flex-1 border-0 bg-base-100"></iframe>`;
      },

      getHeaderTitle(): string {
        if (this.activeTab === "new") return "Neues Dokument erfassen";
        return this.activeDoc ? this.activeDoc.title : "Archiv Übersicht";
      },

      metadata: {
        title: "",
        category: "Brief",
        date: new Date().toISOString().split("T")[0],
        sender: "",
        recipient: "",
        totalAmount: null,
        dueDate: "",
        tags: [
          "Estate",
          "Insurance",
          "Private",
          "Behörden",
          "Finanzen",
          "Gesundheit",
          "Sonstiges",
          "Rechnung",
          "Vertrag",
          "Bescheid",
          "Quittung",
          "Mahnung",
          "Steuer",
          "Strom",
        ],
        tagInput: "",
        summary: "",
        ocrText: "",
        targetPath: "",
      },
      queueLabel: "",
      pendingScans: [],
      isClearingQueue: false,
      editModalOpen: false,
      editSaving: false,
      editForm: {
        id: "",
        title: "",
        category: "",
        date: "",
        sender: "",
        recipient: "",
        totalAmount: "",
        dueDate: "",
        tagsText: "",
        summary: "",
        ocrText: "",
        targetPath: "",
      },

      async init() {
        await this.loadModels();
        await this.loadFolders();
        await this.loadDocuments();
        if (!Alpine.store("scanmate").activeDoc && this.persistedDocId) {
          const found = Alpine.store("scanmate").documents.find((d) => d.id === this.persistedDocId);
          if (found) {
            Alpine.store("scanmate").activeDoc = found;
            this.expandPathParents(found.targetPath);
          }
        }
        this.$watch<ScanDocument | null>("$store.scanmate.activeDoc", (doc) => {
          this.persistedDocId = doc?.id || "";
        });
        await this.loadPendingScans();
      },

      async loadFolders() {
        try {
          const res = await fetch("./api/folders");
          if (res.ok) {
            const data = (await res.json()) as { ok?: boolean; folders?: string[] };
            if (data.ok && Array.isArray(data.folders)) {
              Alpine.store("scanmate").folders = data.folders;
            }
          }
        } catch (err) {
          console.error("Fehler beim Laden der Ordner:", err);
        }
      },

      async loadModels() {
        try {
          const res = await fetch("./api/models");
          if (res.ok) {
            const data = (await res.json()) as { ok?: boolean; models?: ScanModelOption[] };
            if (data.ok && Array.isArray(data.models)) {
              Alpine.store("scanmate").models = data.models;
              if (data.models.length > 0 && !Alpine.store("scanmate").selectedModel) {
                Alpine.store("scanmate").selectedModel = data.models[0].id;
              }
            }
          }
        } catch (err) {
          console.error("Fehler beim Laden der Modelle:", err);
        }
      },

      async loadDocuments() {
        Alpine.store("scanmate").isLoading = true;
        try {
          const res = await fetch("./api/documents?includeInactive=true");
          if (res.ok) {
            const data = (await res.json()) as { ok?: boolean; documents?: ScanDocument[] };
            if (data.ok && Array.isArray(data.documents)) {
              Alpine.store("scanmate").documents = data.documents;
              const deepDocId = new URLSearchParams(globalThis.location.search).get("doc");
              if (deepDocId) {
                const deepDoc = data.documents.find((d) => d.id === deepDocId);
                if (deepDoc) {
                  this.activeTab = "archive";
                  this.previewError = false;
                  Alpine.store("scanmate").activeDoc = deepDoc;
                  this.expandPathParents(deepDoc.targetPath);
                  return;
                }
              }
              const currentActive = Alpine.store("scanmate").activeDoc;
              if (currentActive) {
                Alpine.store("scanmate").activeDoc = data.documents.find((d) => d.id === currentActive.id) || null;
              }
            }
          }
        } catch (err) {
          console.error("Fehler beim Laden der Dokumente:", err);
        } finally {
          Alpine.store("scanmate").isLoading = false;
        }
      },

      filteredDocuments(): ScanDocument[] {
        const gmStore = Alpine.store("scanmate");
        let list = gmStore.documents.filter((d) => this.matchesSearchAndReview(d));

        if (this.selectedTag) {
          const target = this.selectedTag.toLowerCase();
          list = list.filter(
            (d) =>
              Array.isArray(d.tags) &&
              d.tags.some((t) => String(t).toLowerCase() === target),
          );
        }

        return list;
      },

      matchesSearchAndReview(d: ScanDocument): boolean {
        const gmStore = Alpine.store("scanmate");
        if (!this.showInactive && d.inactive === true) return false;
        if (this.onlyUnreviewed && d.reviewed !== false) return false;

        if (gmStore.searchQuery && gmStore.searchQuery.trim().length > 0) {
          const q = gmStore.searchQuery.toLowerCase().trim();
          return Boolean(
            (d.title && d.title.toLowerCase().includes(q)) ||
              (d.sender && d.sender.toLowerCase().includes(q)) ||
              (d.category && d.category.toLowerCase().includes(q)) ||
              (d.targetPath && d.targetPath.toLowerCase().includes(q)) ||
              (d.summary && d.summary.toLowerCase().includes(q)) ||
              (d.ocrText && d.ocrText.toLowerCase().includes(q)) ||
              (d.tags && d.tags.some((t) => t.toLowerCase().includes(q))),
          );
        }

        return true;
      },

      get unreviewedCount(): number {
        const gmStore = Alpine.store("scanmate");
        return (gmStore.documents || []).filter((d) => d.reviewed === false).length;
      },

      toggleUnreviewedFilter() {
        this.onlyUnreviewed = !this.onlyUnreviewed;
      },

      get inactiveCount(): number {
        const gmStore = Alpine.store("scanmate");
        return (gmStore.documents || []).filter((d) => d.inactive === true).length;
      },

      toggleInactiveFilter() {
        this.showInactive = !this.showInactive;
      },

      async toggleDocumentInactive(doc: ScanDocument) {
        if (!doc?.id) return;
        const nextInactive = doc.inactive !== true;
        try {
          const res = await fetch(`./api/documents/${encodeURIComponent(doc.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ inactive: nextInactive }),
          });
          const data = (await res.json()) as { ok?: boolean; error?: string; document?: ScanDocument };
          if (!res.ok || !data.ok || !data.document) {
            alert(`Fehler: ${data.error || "Status konnte nicht aktualisiert werden"}`);
            return;
          }
          const updatedDoc = data.document;
          const gmStore = Alpine.store("scanmate");
          gmStore.documents = gmStore.documents.map((d) => (d.id === doc.id ? updatedDoc : d));
          if (gmStore.activeDoc?.id === doc.id) {
            if (nextInactive && !this.showInactive) {
              const remaining = this.filteredDocuments();
              gmStore.activeDoc = remaining[0] ?? null;
            } else {
              gmStore.activeDoc = updatedDoc;
            }
          }
        } catch (err) {
          alert(`Verbindungsfehler: ${err instanceof Error ? err.message : "Unbekannt"}`);
        }
      },

      async markDocumentReviewed(doc: ScanDocument) {
        if (!doc?.id) return;
        try {
          const res = await fetch(`./api/documents/${encodeURIComponent(doc.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reviewed: true }),
          });
          const data = (await res.json()) as { ok?: boolean; error?: string; document?: ScanDocument };
          if (!res.ok || !data.ok || !data.document) {
            alert(`Fehler: ${data.error || "Status konnte nicht aktualisiert werden"}`);
            return;
          }
          const updatedDoc = data.document;
          const gmStore = Alpine.store("scanmate");
          gmStore.documents = gmStore.documents.map((d) => (d.id === doc.id ? updatedDoc : d));
          if (gmStore.activeDoc?.id === doc.id) {
            gmStore.activeDoc = updatedDoc;
          }
        } catch (err) {
          alert(`Verbindungsfehler: ${err instanceof Error ? err.message : "Unbekannt"}`);
        }
      },

      get availableTags(): { tag: string; count: number }[] {
        const gmStore = Alpine.store("scanmate");
        const counts = new Map<string, { tag: string; count: number }>();
        for (const doc of (gmStore.documents || []).filter((d) => this.matchesSearchAndReview(d))) {
          for (const raw of doc.tags || []) {
            const tag = String(raw).trim();
            if (!tag) continue;
            const key = tag.toLowerCase();
            const existing = counts.get(key);
            if (existing) {
              existing.count += 1;
            } else {
              counts.set(key, { tag, count: 1 });
            }
          }
        }
        return [...counts.values()].sort(
          (a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "de", { sensitivity: "base" }),
        );
      },

      toggleTagFilter(tag: string) {
        if (!tag) return;
        this.selectedTag = this.selectedTag.toLowerCase() === tag.toLowerCase() ? "" : tag;
      },

      clearTagFilter() {
        this.selectedTag = "";
      },

      isFolderExpanded(folderPath: string): boolean {
        return Array.isArray(this.expandedFolders) && this.expandedFolders.includes(folderPath);
      },

      toggleFolder(folderPath: string) {
        if (this.isFolderExpanded(folderPath)) {
          this.expandedFolders = this.expandedFolders.filter((p) => p !== folderPath);
        } else {
          this.expandedFolders = [...(this.expandedFolders || []), folderPath];
        }
      },

      collapseAllFolders() {
        this.expandedFolders = [];
      },

      expandPathParents(folderPath: string | undefined) {
        if (!folderPath) return;
        const parts = String(folderPath).split("/").filter(Boolean);
        const next = new Set(this.expandedFolders || []);
        let acc = "";
        for (const part of parts) {
          acc = acc ? `${acc}/${part}` : part;
          next.add(acc);
        }
        this.expandedFolders = [...next];
      },

      get hasTreeFilter(): boolean {
        const gmStore = Alpine.store("scanmate");
        return Boolean(
          (gmStore.searchQuery && gmStore.searchQuery.trim()) ||
            this.selectedTag ||
            this.onlyUnreviewed,
        );
      },

      isTreeDirExpanded(folderPath: string): boolean {
        return this.hasTreeFilter || this.isFolderExpanded(folderPath);
      },

      getDocDeeplinkUrl(doc: ScanDocument | null | undefined): string {
        const url = new URL(globalThis.location.href);
        if (doc?.id) {
          url.searchParams.set("doc", doc.id);
        } else {
          url.searchParams.delete("doc");
        }
        return url.toString();
      },

      syncDocUrl(doc: ScanDocument | null) {
        if (!globalThis.history?.replaceState) return;
        globalThis.history.replaceState(null, "", this.getDocDeeplinkUrl(doc));
      },

      async copyDocDeeplink(doc: ScanDocument) {
        if (!doc?.id) return;
        try {
          await navigator.clipboard.writeText(this.getDocDeeplinkUrl(doc));
          this.deeplinkCopied = true;
          setTimeout(() => {
            this.deeplinkCopied = false;
          }, 2000);
        } catch (err) {
          console.error("Deeplink konnte nicht kopiert werden:", err);
        }
      },

      selectTreeItem(item: TreeItem) {
        if (!item) return;
        if (item.type === "directory") {
          this.toggleFolder(item.path);
          return;
        }
        const gmStore = Alpine.store("scanmate");
        const doc = (gmStore.documents || []).find((d) => d.id === item.id) || item.doc;
        if (doc) {
          this.activeTab = "archive";
          this.previewError = false;
          gmStore.activeDoc = doc;
          this.syncDocUrl(doc);
          this.mobileMenuOpen = false;
        }
      },

      isTreeItemActive(item: TreeItem): boolean {
        if (!item || item.type !== "doc") return false;
        return this.activeTab === "archive" && Alpine.store("scanmate").activeDoc?.id === item.id;
      },

      getTreeItemStyle(item: TreeItem): string {
        const depth = item?.depth || 0;
        return `padding-left: ${depth * 14 + 8}px`;
      },

      isTagSelected(tag: string): boolean {
        if (!this.selectedTag || !tag) return false;
        return this.selectedTag.toLowerCase() === String(tag).toLowerCase();
      },

      get visibleTreeItems(): TreeItem[] {
        const gmStore = Alpine.store("scanmate");
        const docs = this.filteredDocuments();
        const hasFilter = this.hasTreeFilter;

        interface DirNode {
          name: string;
          path: string;
          children: Map<string, DirNode>;
          docs: ScanDocument[];
        }

        const root: DirNode = { name: "", path: "", children: new Map(), docs: [] };
        const ensureDir = (folderPath: string): DirNode => {
          const parts = String(folderPath || "").split("/").filter(Boolean);
          let curr = root;
          let acc = "";
          for (const part of parts) {
            acc = acc ? `${acc}/${part}` : part;
            let child = curr.children.get(part);
            if (!child) {
              child = { name: part, path: acc, children: new Map(), docs: [] };
              curr.children.set(part, child);
            }
            curr = child;
          }
          return curr;
        };

        if (!hasFilter) {
          for (const folder of gmStore.folders || []) {
            if (folder) ensureDir(folder);
          }
        }

        for (const doc of docs) {
          const dir = doc.targetPath ? ensureDir(doc.targetPath) : root;
          dir.docs.push(doc);
        }

        const list: TreeItem[] = [];
        const traverse = (node: DirNode, depth = 0) => {
          const dirs = [...node.children.values()].sort((a, b) => a.name.localeCompare(b.name, "de", { sensitivity: "base" }));
          for (const dir of dirs) {
            list.push({
              treeKey: `dir:${dir.path}`,
              type: "directory",
              name: dir.name,
              path: dir.path,
              depth,
            });
            if (hasFilter || this.isFolderExpanded(dir.path)) {
              traverse(dir, depth + 1);
            }
          }
          const sortedDocs = [...node.docs].sort((a, b) => (b.date || b.createdAt || "").localeCompare(a.date || a.createdAt || ""));
          for (const doc of sortedDocs) {
            list.push({
              treeKey: `doc:${doc.id}`,
              type: "doc",
              id: doc.id,
              doc,
              depth,
            });
          }
        };

        traverse(root, 0);
        return list;
      },

      openNewScan() {
        this.pages = [];
        this.resetMetadata();
        this.activeTab = "new";
        this.openScannerForPage(-1);
      },

      resetMetadata() {
        this.metadata = {
          title: "",
          category: "Brief",
          date: new Date().toISOString().split("T")[0],
          sender: "",
          recipient: "",
          totalAmount: null,
          dueDate: "",
          tags: [],
          tagInput: "",
          summary: "",
          ocrText: "",
        };
      },

      openScannerForPage(pageIndex = -1) {
        globalThis.dispatchEvent(
          new CustomEvent("open-scan-editor", {
            detail: {
              pageIndex,
              existingImage: pageIndex >= 0 ? this.pages[pageIndex]?.dataUrl : null,
            },
          }),
        );
      },

      onPageCaptured(detail: { pageIndex: number; dataUrl: string }) {
        const { pageIndex, dataUrl } = detail;
        if (!dataUrl) return;

        if (pageIndex >= 0 && pageIndex < this.pages.length) {
          this.pages[pageIndex].dataUrl = dataUrl;
        } else {
          this.pages.push({
            id: crypto.randomUUID(),
            dataUrl,
            rotation: 0,
          });
        }
        this.activeTab = "new";
      },

      removePage(idx: number) {
        this.pages.splice(idx, 1);
      },

      movePageUp(idx: number) {
        if (idx > 0) {
          const temp = this.pages[idx];
          this.pages[idx] = this.pages[idx - 1];
          this.pages[idx - 1] = temp;
        }
      },

      movePageDown(idx: number) {
        if (idx < this.pages.length - 1) {
          const temp = this.pages[idx];
          this.pages[idx] = this.pages[idx + 1];
          this.pages[idx + 1] = temp;
        }
      },

      addTag() {
        const tag = this.metadata.tagInput?.trim();
        if (tag && !this.metadata.tags.includes(tag)) {
          this.metadata.tags.push(tag);
        }
        this.metadata.tagInput = "";
      },

      removeTag(idx: number) {
        this.metadata.tags.splice(idx, 1);
      },

      async runAiExtraction() {
        if (this.pages.length === 0) return;
        this.isAnalyzing = true;

        try {
          const images = this.pages.map((p) => p.dataUrl);
          const res = await fetch("./api/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              pages: images,
              model: Alpine.store("scanmate").selectedModel,
            }),
          });

          const data = (await res.json()) as {
            ok?: boolean;
            error?: string;
            data?: Partial<ScanAppMetadata>;
          };
          if (data.ok && data.data) {
            const ext = data.data;
            if (ext.title) this.metadata.title = ext.title;
            if (ext.category) this.metadata.category = ext.category;
            if (ext.date) this.metadata.date = ext.date;
            if (ext.sender) this.metadata.sender = ext.sender;
            if (ext.recipient) this.metadata.recipient = ext.recipient;
            if (ext.totalAmount !== undefined && ext.totalAmount !== null) {
              this.metadata.totalAmount = ext.totalAmount;
            }
            if (ext.dueDate) this.metadata.dueDate = ext.dueDate;
            if (Array.isArray(ext.tags)) {
              const merged = new Set([...this.metadata.tags, ...ext.tags]);
              this.metadata.tags = Array.from(merged);
            }
            if (ext.summary) this.metadata.summary = ext.summary;
            if (ext.ocrText) this.metadata.ocrText = ext.ocrText;
          } else {
            alert(`KI-Analyse Fehler: ${data.error || "Unbekannter Fehler"}`);
          }
        } catch (err) {
          console.error("Fehler bei KI Analyse:", err);
          alert(`Verbindungsfehler: ${err instanceof Error ? err.message : "Unbekannt"}`);
        } finally {
          this.isAnalyzing = false;
        }
      },

      async saveCurrentDocument() {
        if (this.pages.length === 0) {
          alert("Bitte scanne mindestens eine Seite.");
          return;
        }
        this.isSaving = true;

        try {
          const payload = {
            title: this.metadata.title || "Dokument",
            category: this.metadata.category || "Sonstiges",
            date: this.metadata.date,
            sender: this.metadata.sender,
            recipient: this.metadata.recipient,
            totalAmount: this.metadata.totalAmount ? Number(this.metadata.totalAmount) : undefined,
            dueDate: this.metadata.dueDate || undefined,
            tags: this.metadata.tags,
            summary: this.metadata.summary,
            ocrText: this.metadata.ocrText,
            targetPath: this.metadata.targetPath || undefined,
            pages: this.pages.map((p) => p.dataUrl),
          };

          const res = await fetch("./api/documents", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

          const data = (await res.json()) as { ok?: boolean; error?: string; document?: ScanDocument };
          if (data.ok && data.document) {
            await this.loadDocuments();
            this.activeTab = "archive";
            Alpine.store("scanmate").activeDoc = data.document;
            this.pages = [];
            this.resetMetadata();
          } else {
            alert(`Fehler beim Speichern: ${data.error || "Unbekannt"}`);
          }
        } catch (err) {
          console.error("Fehler beim Speichern:", err);
          alert(`Verbindungsfehler: ${err instanceof Error ? err.message : "Unbekannt"}`);
        } finally {
          this.isSaving = false;
        }
      },

      async loadPendingScans() {
        try {
          const res = await fetch("./api/pending");
          if (res.ok) {
            const data = (await res.json()) as { ok?: boolean; items?: PendingScanItem[] };
            if (data.ok && Array.isArray(data.items)) {
              this.pendingScans = data.items;
            }
          }
        } catch (err) {
          console.error("Fehler beim Laden der Pending-Queue:", err);
        }
      },

      async queueCurrentScan() {
        if (this.pages.length === 0) {
          alert("Bitte scanne mindestens eine Seite.");
          return;
        }
        this.isSaving = true;
        try {
          const res = await fetch("./api/pending", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              pages: this.pages.map((p) => p.dataUrl),
              label: this.queueLabel.trim() || undefined,
            }),
          });
          const data = (await res.json()) as { ok?: boolean; error?: string };
          if (data.ok) {
            this.pages = [];
            this.queueLabel = "";
            await this.loadPendingScans();
          } else {
            alert(`Fehler beim Einreihen: ${data.error || "Unbekannt"}`);
          }
        } catch (err) {
          console.error("Fehler beim Einreihen:", err);
          alert(`Verbindungsfehler: ${err instanceof Error ? err.message : "Unbekannt"}`);
        } finally {
          this.isSaving = false;
        }
      },

      async deletePendingScanItem(id: string) {
        if (!id) return;
        const item = this.pendingScans.find((entry) => entry.id === id);
        const label = item?.label || id;

        if (!confirm(`Eintrag "${label}" wirklich aus der Queue löschen?`)) {
          return;
        }
        if (
          !confirm(
            `Zweite Bestätigung: "${label}" wird unwiderruflich aus der Queue entfernt. Fortfahren?`,
          )
        ) {
          return;
        }

        try {
          const res = await fetch(`./api/pending/${encodeURIComponent(id)}`, { method: "DELETE" });
          if (res.ok) {
            await this.loadPendingScans();
          }
        } catch (err) {
          console.error("Fehler beim Löschen aus Queue:", err);
        }
      },

      async clearAllPendingScans() {
        const count = this.pendingScans.length;
        if (count === 0 || this.isClearingQueue) return;

        if (!confirm(`Wirklich alle ${count} Einträge aus der Agent-Queue löschen?`)) {
          return;
        }
        if (
          !confirm(
            `Zweite Bestätigung: Alle ${count} offenen Scans/PDFs werden unwiderruflich aus der Queue entfernt. Fortfahren?`,
          )
        ) {
          return;
        }

        this.isClearingQueue = true;
        try {
          const res = await fetch("./api/pending", { method: "DELETE" });
          if (res.ok) {
            await this.loadPendingScans();
          } else {
            alert("Fehler beim Leeren der Queue.");
          }
        } catch (err) {
          console.error("Fehler beim Leeren der Queue:", err);
          alert(`Verbindungsfehler: ${err instanceof Error ? err.message : "Unbekannt"}`);
        } finally {
          this.isClearingQueue = false;
        }
      },

      async renameFolderPrompt(oldPath: string) {
        if (!oldPath) return;
        const input = prompt("Ordner umbenennen / verschieben nach:", oldPath);
        if (input === null) return;
        const newPath = input.trim().replace(/^\/+|\/+$/g, "");
        if (!newPath || newPath === oldPath) return;

        try {
          const res = await fetch("./api/folders/rename", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ oldPath, newPath }),
          });
          const data = (await res.json()) as { ok?: boolean; error?: string; path?: string };
          if (!res.ok || !data.ok) {
            alert(`Fehler: ${data.error || "Ordner konnte nicht umbenannt werden"}`);
            return;
          }
          await this.loadFolders();
          await this.loadDocuments();
          if (data.path) {
            this.expandPathParents(data.path);
          }
        } catch (err) {
          alert(`Verbindungsfehler: ${err instanceof Error ? err.message : "Unbekannt"}`);
        }
      },

      openEditModal(doc: ScanDocument) {
        if (!doc?.id) return;
        this.editForm = {
          id: doc.id,
          title: doc.title ?? "",
          category: doc.category ?? "",
          date: doc.date ?? "",
          sender: doc.sender ?? "",
          recipient: doc.recipient ?? "",
          totalAmount: doc.totalAmount !== undefined && doc.totalAmount !== null ? String(doc.totalAmount) : "",
          dueDate: doc.dueDate ?? "",
          tagsText: Array.isArray(doc.tags) ? doc.tags.join(", ") : "",
          summary: doc.summary ?? "",
          ocrText: doc.ocrText ?? "",
          targetPath: doc.targetPath ?? "",
        };
        this.editModalOpen = true;
      },

      closeEditModal() {
        this.editModalOpen = false;
      },

      getEditTagsList(): string[] {
        return String(this.editForm.tagsText || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
      },

      isEditTagActive(tag: string): boolean {
        const needle = String(tag || "").trim().toLowerCase();
        return this.getEditTagsList().some((t) => t.toLowerCase() === needle);
      },

      toggleEditTag(tag: string) {
        const clean = String(tag || "").trim();
        if (!clean) return;
        const needle = clean.toLowerCase();
        const current = this.getEditTagsList();
        const next = current.some((t) => t.toLowerCase() === needle) ? current.filter((t) => t.toLowerCase() !== needle) : [...current, clean];
        this.editForm.tagsText = next.join(", ");
      },

      async saveEditedDoc() {
        if (!this.editForm.id || this.editSaving) return;
        const title = this.editForm.title.trim();
        if (!title) {
          alert("Bitte einen Dokumenttitel angeben.");
          return;
        }

        const rawAmount = String(this.editForm.totalAmount || "").trim().replace(",", ".");
        let parsedAmount: number | undefined;
        if (rawAmount !== "") {
          const num = Number(rawAmount);
          if (!Number.isFinite(num)) {
            alert("Bitte einen gültigen Betrag eingeben.");
            return;
          }
          parsedAmount = num;
        }

        const tags = String(this.editForm.tagsText || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);

        const payload = {
          title,
          category: this.editForm.category.trim() || "Sonstiges",
          date: this.editForm.date.trim() || undefined,
          sender: this.editForm.sender.trim() || undefined,
          recipient: this.editForm.recipient.trim() || undefined,
          totalAmount: parsedAmount,
          dueDate: this.editForm.dueDate.trim() || undefined,
          tags,
          summary: this.editForm.summary.trim() || undefined,
          ocrText: this.editForm.ocrText.trim() || undefined,
          targetPath: this.editForm.targetPath.trim(),
        };

        this.editSaving = true;
        try {
          const res = await fetch(`./api/documents/${encodeURIComponent(this.editForm.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = (await res.json()) as { ok?: boolean; error?: string; document?: ScanDocument };
          if (!res.ok || !data.ok || !data.document) {
            alert(`Fehler: ${data.error || "Dokument konnte nicht gespeichert werden"}`);
            return;
          }
          const updatedDoc = data.document;
          const gmStore = Alpine.store("scanmate");
          gmStore.documents = gmStore.documents.map((d) => (d.id === updatedDoc.id ? updatedDoc : d));
          if (gmStore.activeDoc?.id === updatedDoc.id) {
            gmStore.activeDoc = updatedDoc;
          }
          await this.loadFolders();
          this.expandPathParents(updatedDoc.targetPath);
          this.editModalOpen = false;
        } catch (err) {
          alert(`Verbindungsfehler: ${err instanceof Error ? err.message : "Unbekannt"}`);
        } finally {
          this.editSaving = false;
        }
      },

      async moveDocumentPrompt(doc: ScanDocument) {
        if (!doc?.id) return;
        const input = prompt("Dokument verschieben nach (Ordnerpfad):", doc.targetPath ?? "");
        if (input === null) return;
        const targetPath = input.trim().replace(/^\/+|\/+$/g, "");
        if (targetPath === (doc.targetPath ?? "")) return;

        try {
          const res = await fetch(`./api/documents/${encodeURIComponent(doc.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ targetPath }),
          });
          const data = (await res.json()) as { ok?: boolean; error?: string; document?: ScanDocument };
          if (!res.ok || !data.ok || !data.document) {
            alert(`Fehler: ${data.error || "Dokument konnte nicht verschoben werden"}`);
            return;
          }
          const updatedDoc = data.document;
          const gmStore = Alpine.store("scanmate");
          gmStore.documents = gmStore.documents.map((d) => (d.id === updatedDoc.id ? updatedDoc : d));
          if (gmStore.activeDoc?.id === updatedDoc.id) {
            gmStore.activeDoc = updatedDoc;
          }
          await this.loadFolders();
          this.expandPathParents(updatedDoc.targetPath);
        } catch (err) {
          alert(`Verbindungsfehler: ${err instanceof Error ? err.message : "Unbekannt"}`);
        }
      },

      async deleteDoc(doc: ScanDocument) {
        if (!confirm(`Dokument "${doc.title}" wirklich löschen?`)) return;

        try {
          const res = await fetch(`./api/documents/${doc.id}`, { method: "DELETE" });
          if (res.ok) {
            if (Alpine.store("scanmate").activeDoc?.id === doc.id) {
              Alpine.store("scanmate").activeDoc = null;
              this.syncDocUrl(null);
            }
            await this.loadDocuments();
          }
        } catch (err) {
          console.error("Fehler beim Löschen:", err);
        }
      },
    };
    return store;
  });
}
