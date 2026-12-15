/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { ScanAlpineInstance, ScanAlpineMagics, ScanDocument } from "../types.ts";
import type { ScanAppStore } from "./types.ts";

/** Dokument-CRUD- und Ordner-Umbenennungs-Methoden inkl. Edit-Modal. */
export function createScanDocCrudMethods(Alpine: ScanAlpineInstance): Record<string, unknown> & ThisType<ScanAppStore & ScanAlpineMagics> {
  return {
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
}
