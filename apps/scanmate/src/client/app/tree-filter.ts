/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { ScanAlpineInstance, ScanAlpineMagics, ScanDocument, TreeItem } from "../types.ts";
import type { ScanAppStore } from "./types.ts";

/** Filter-, Tag-, Verzeichnisbaum- und Deeplink-Methoden des ScanApp-Stores. */
export function createScanTreeAndFilterMethods(Alpine: ScanAlpineInstance): Record<string, unknown> & ThisType<ScanAppStore & ScanAlpineMagics> {
  return {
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
  };
}
