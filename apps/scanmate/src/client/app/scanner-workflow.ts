/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { PendingScanItem, ScanAlpineInstance, ScanAlpineMagics, ScanDocument } from "../types.ts";
import type { ScanAppMetadata, ScanAppStore } from "./types.ts";

/** Scan-Workflow-Methoden: Seitenverwaltung, KI-Extraktion, Speichern und Pending-Queue. */
export function createScanWorkflowMethods(Alpine: ScanAlpineInstance): Record<string, unknown> & ThisType<ScanAppStore & ScanAlpineMagics> {
  return {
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
  };
}
