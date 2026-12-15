/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { NotemateStore, SearchResult, TreeNode, VisibleTreeNode } from "../types.ts";

/** Verzeichnisbaum-, Such- und Datei-CRUD-Methoden (Erstellen, Umbenennen, Verschieben, Löschen). */
export function createNotesTreeAndCrudMethods(): ThisType<NotemateStore> {
  return {
    async refreshTree() {
      try {
        const res = await fetch("./api/tree");
        if (res.ok) {
          const data = (await res.json()) as {
            tree?: TreeNode[];
            nsfwUnlocked?: boolean;
            hiddenCount?: number;
          };
          this.tree = data.tree || [];
          this.nsfwUnlocked = Boolean(data.nsfwUnlocked);
          this.nsfwHiddenCount = Number(data.hiddenCount || 0);
        }
      } catch (err) {
        console.error("Failed to load file tree:", err);
      }
    },

    findFirstFile(nodes: TreeNode[]): TreeNode | null {
      for (const node of nodes) {
        if (node.type === "file") return node;
        if (node.type === "directory" && node.children) {
          const found = this.findFirstFile(node.children);
          if (found) return found;
        }
      }
      return null;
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

    selectTreeItem(item: TreeNode) {
      if (!item) return;
      if (item.type === "directory") {
        this.toggleFolder(item.path);
      } else {
        void this.loadNote(item.path);
        this.mobileMenuOpen = false;
      }
    },

    selectSearchResult(path: string) {
      if (!path) return;
      void this.loadNote(path);
      this.clearSearch();
      this.mobileMenuOpen = false;
    },

    get visibleTreeItems(): VisibleTreeNode[] {
      const list: VisibleTreeNode[] = [];
      const activeTag = (this.selectedTag || "").trim().toLowerCase();

      const matchesTag = (node: TreeNode): boolean => {
        if (!activeTag) return true;
        if (node.type === "file") {
          return Array.isArray(node.tags) && node.tags.some((t) => String(t).toLowerCase() === activeTag);
        }
        return Array.isArray(node.children) && node.children.some(matchesTag);
      };

      const traverse = (nodes: TreeNode[], depth = 0) => {
        if (!Array.isArray(nodes)) return;
        for (const node of nodes) {
          if (activeTag && !matchesTag(node)) continue;
          list.push({ ...node, depth });
          const expanded = activeTag ? true : this.isFolderExpanded(node.path);
          if (node.type === "directory" && node.children && expanded) {
            traverse(node.children, depth + 1);
          }
        }
      };
      traverse(this.tree, 0);
      return list;
    },

    async createNewNote(parentDir = "", event: Event | null = null) {
      event?.stopPropagation?.();
      const defaultName = "Neue Notiz";
      const name = prompt("Name der neuen Notiz:", defaultName);
      if (!name || !name.trim()) return;

      const cleanName = name.trim().endsWith(".md") ? name.trim() : `${name.trim()}.md`;
      const fullPath = parentDir ? `${parentDir}/${cleanName}` : cleanName;

      this.isSaving = true;
      try {
        const res = await fetch("./api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: fullPath,
            content: `# ${name.trim().replace(/\.md$/, "")}\n\n`,
          }),
        });

        if (res.ok) {
          await this.refreshTree();
          if (this.viewMode === "preview") {
            this.viewMode = "edit";
          }
          await this.loadNote(fullPath);
          this.showToast("✓ Notiz angelegt");
        }
      } catch (err) {
        this.showToast("Fehler beim Erstellen: " + (err instanceof Error ? err.message : "Unbekannt"));
      } finally {
        this.isSaving = false;
      }
    },

    async createNewFolder(parentDir = "") {
      const name = prompt("Name des neuen Ordners:");
      if (!name || !name.trim()) return;

      const fullPath = parentDir ? `${parentDir}/${name.trim()}` : name.trim();

      try {
        const res = await fetch("./api/folders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: fullPath }),
        });

        if (res.ok) {
          if (!this.expandedFolders.includes(fullPath)) {
            this.expandedFolders.push(fullPath);
          }
          await this.refreshTree();
          this.showToast("✓ Ordner erstellt");
        }
      } catch (err) {
        this.showToast("Fehler beim Erstellen des Ordners: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    async deleteItem(path: string, isDirectory = false, event: Event | null = null) {
      event?.stopPropagation?.();
      const label = isDirectory ? "diesen Ordner inklusive Inhalt" : "diese Notiz";
      if (!confirm(`Möchtest du ${label} wirklich löschen?`)) return;

      try {
        const res = await fetch(`./api/notes?path=${encodeURIComponent(path)}`, { method: "DELETE" });

        if (res.ok) {
          this.showToast("✓ Gelöscht");
          await Promise.all([this.refreshTree(), this.refreshTags()]);
          if (this.notePath === path) {
            const first = this.findFirstFile(this.tree);
            if (first) {
              await this.loadNote(first.path);
            } else {
              this.notePath = "";
              this.noteTitle = "";
              this.noteContent = "";
              this.noteUpdatedAt = null;
              this.noteTags = [];
              this.isDirty = false;
            }
          }
        }
      } catch (err) {
        this.showToast("Fehler beim Löschen: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    async renameItem(oldPath: string, event: Event | null = null) {
      event?.stopPropagation?.();
      const currentName = oldPath.split("/").pop() || "";
      const isFile = oldPath.endsWith(".md");
      const defaultName = isFile ? currentName.replace(/\.md$/, "") : currentName;

      const newName = prompt("Neuer Name:", defaultName);
      if (!newName || !newName.trim() || newName.trim() === defaultName) return;

      const parts = oldPath.split("/");
      parts.pop();
      const parentDir = parts.join("/");

      const cleanNew = isFile ? newName.trim().endsWith(".md") ? newName.trim() : `${newName.trim()}.md` : newName.trim();
      const newPath = parentDir ? `${parentDir}/${cleanNew}` : cleanNew;

      try {
        const res = await fetch("./api/rename", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ oldPath, newPath }),
        });

        if (res.ok) {
          this.showToast("✓ Umbenannt");
          await this.refreshTree();
          if (this.notePath === oldPath) {
            await this.loadNote(newPath);
          }
        }
      } catch (err) {
        this.showToast("Fehler beim Umbenennen: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    get availableMoveFolders(): string[] {
      const folders: string[] = [];
      const src = this.moveSourcePath;
      const collect = (nodes: TreeNode[]) => {
        if (!Array.isArray(nodes)) return;
        for (const node of nodes) {
          if (node.type !== "directory") continue;
          if (!src || (node.path !== src && !node.path.startsWith(`${src}/`))) {
            folders.push(node.path);
          }
          if (node.children) collect(node.children);
        }
      };
      collect(this.tree);
      return folders.sort((a, b) => a.localeCompare(b, "de", { sensitivity: "base" }));
    },

    openMoveModal(path: string, event: Event | null = null) {
      event?.stopPropagation?.();
      if (!path || !path.endsWith(".md")) return;
      this.moveSourcePath = path;
      const parts = path.split("/");
      parts.pop();
      this.moveTargetFolder = parts.join("/");
      this.moveModalOpen = true;
    },

    closeMoveModal() {
      this.moveModalOpen = false;
      this.moveSourcePath = "";
      this.moveTargetFolder = "";
    },

    async confirmMoveItem() {
      const oldPath = this.moveSourcePath;
      if (!oldPath) return;

      const fileName = oldPath.split("/").pop() || "";
      const newPath = this.moveTargetFolder ? `${this.moveTargetFolder}/${fileName}` : fileName;
      if (newPath === oldPath) {
        this.closeMoveModal();
        return;
      }

      try {
        const res = await fetch("./api/rename", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ oldPath, newPath }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(data.error || "HTTP " + res.status);

        const wasOpen = this.notePath === oldPath;
        this.closeMoveModal();
        await this.refreshTree();
        if (wasOpen) {
          await this.loadNote(newPath, false);
        }
        this.showToast("✓ Verschoben");
      } catch (err) {
        this.showToast("Fehler beim Verschieben: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    async performSearch() {
      const q = this.searchQuery.trim();
      if (!q) {
        this.searchResults = [];
        this.isSearching = false;
        return;
      }

      this.isSearching = true;
      try {
        const res = await fetch(`./api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchResult[] };
          this.searchResults = data.results || [];
        }
      } catch (err) {
        console.error("Search error:", err);
      }
    },

    clearSearch() {
      this.searchQuery = "";
      this.searchResults = [];
      this.isSearching = false;
    },

    onSearchKeydown(event: KeyboardEvent) {
      if (event && event.key === "Escape") {
        if (this.searchQuery) {
          event.stopPropagation();
        }
        this.clearSearch();
      }
    },
  };
}
