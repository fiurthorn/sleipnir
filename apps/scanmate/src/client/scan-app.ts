/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { ScanAlpineInstance, ScanAlpineMagics, ScanDocument, ScanModelOption } from "./types.ts";
import { createScanDocCrudMethods } from "./app/doc-crud.ts";
import { createScanWorkflowMethods } from "./app/scanner-workflow.ts";
import { createScanTreeAndFilterMethods } from "./app/tree-filter.ts";
import { mergeDescriptors, type ScanAppStore } from "./app/types.ts";

/** Registriert die Haupt-Alpine-Komponente 'scanApp' aus ihren fachlichen Slices. */
export function registerScanApp(Alpine: ScanAlpineInstance): void {
  Alpine.data("scanApp", () => {
    const store: Partial<ScanAppStore> & ThisType<ScanAppStore & ScanAlpineMagics> = {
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
    };
    return mergeDescriptors(
      store as unknown as Record<string, unknown>,
      createScanTreeAndFilterMethods(Alpine),
      createScanWorkflowMethods(Alpine),
      createScanDocCrudMethods(Alpine),
    ) as unknown as ScanAppStore;
  });
}
