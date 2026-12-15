/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { createMarkdownEditor, type MarkdownEditorController } from "@sleipnir/client";
import type { NotemateStore, SearchResult, TagCount, TreeNode, VisibleTreeNode } from "./types.ts";

interface MarkedGlobal {
  parse: (text: string) => string;
}

const win = globalThis as unknown as {
  marked?: MarkedGlobal;
  showAlert?: (message: string, level?: string, timeout?: number) => void;
};

export function createNotesMethods(): ThisType<NotemateStore> {
  let noteEditor: MarkdownEditorController | null = null;

  return {
    initNoteEditor(this: NotemateStore, el: HTMLElement) {
      if (noteEditor) {
        noteEditor.destroy();
        noteEditor = null;
      }
      el.innerHTML = "";
      const editor = createMarkdownEditor({
        parent: el,
        value: this.noteContent ?? "",
        readOnly: !this.notePath || this.isLoading,
        placeholder: "Beginne hier zu schreiben... (Markdown, Strg+F Suchen, Alt+Shift+F Formatieren, Strg+V Bild)",
        onChange: (val) => {
          if (this.noteContent !== val) {
            this.noteContent = val;
            this.markDirty();
          }
        },
        onSave: () => {
          void this.saveCurrentNote();
        },
        onFormat: () => {
          void this.saveCurrentNote();
        },
        onPaste: (event, controller) => {
          void this.handlePaste(event, controller);
        },
        onDrop: (event, controller) => {
          void this.handleDrop(event, controller);
        },
      });
      noteEditor = editor;

      this.$watch("noteContent", (next: unknown) => {
        if (typeof next === "string") {
          editor.setValue(next);
        }
      });
      this.$watch("notePath", () => {
        editor.setReadOnly(!this.notePath || this.isLoading);
      });
      this.$watch("isLoading", () => {
        editor.setReadOnly(!this.notePath || this.isLoading);
      });
    },
    showToast(message: string, duration = 3000) {
      if (typeof win.showAlert === "function") {
        const lower = String(message).toLowerCase();
        const isError = lower.includes("fehler") || lower.includes("error");
        const isSuccess = String(message).startsWith("✓");
        const level = isError ? "error" : isSuccess ? "success" : "info";
        win.showAlert(message, level, duration);
      }
    },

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

    openNsfwUnlockModal(targetPath = "") {
      this.pendingNsfwPath = targetPath || "";
      this.nsfwModalOpen = true;
    },

    closeNsfwModal() {
      this.nsfwModalOpen = false;
      this.pendingNsfwPath = "";
    },

    async confirmUnlockNsfw() {
      try {
        const res = await fetch("./api/nsfw/unlock", { method: "POST" });
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        const targetPath = this.pendingNsfwPath;
        this.closeNsfwModal();
        await Promise.all([this.refreshTree(), this.refreshTags()]);
        if (this.searchQuery.trim()) {
          await this.performSearch();
        }
        if (this.appMode === "kanban") {
          await this.refreshKanban();
        }
        if (targetPath) {
          await this.loadNote(targetPath, false);
        }
        this.showToast("✓ NSFW-Inhalte für 1 Stunde freigeschaltet");
      } catch (err) {
        this.showToast("Fehler beim Freischalten: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    async lockNsfw() {
      try {
        const res = await fetch("./api/nsfw/lock", { method: "POST" });
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        if (this.isNsfwTag(this.selectedTag)) {
          this.selectedTag = "";
        }
        const wasViewingNsfw = this.hasNsfwTag(this.noteTags);
        await Promise.all([this.refreshTree(), this.refreshTags()]);
        if (this.searchQuery.trim()) {
          await this.performSearch();
        }
        if (this.appMode === "kanban") {
          if (this.isNsfwTag(this.kanbanTagFilter)) {
            this.kanbanTagFilter = "";
          }
          await this.refreshKanban();
        }
        if (wasViewingNsfw) {
          const first = this.findFirstFile(this.tree);
          if (first) {
            await this.loadNote(first.path, false);
          } else {
            this.notePath = "";
            this.noteTitle = "";
            this.noteContent = "";
            this.noteUpdatedAt = null;
            this.noteTags = [];
            this.isDirty = false;
          }
        }
        this.showToast("🔒 NSFW-Inhalte gesperrt");
      } catch (err) {
        this.showToast("Fehler beim Sperren: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    async refreshTags() {
      try {
        const res = await fetch("./api/tags");
        if (res.ok) {
          const data = (await res.json()) as { tags?: TagCount[] };
          this.allTags = data.tags || [];
        }
      } catch (err) {
        console.error("Failed to load tags:", err);
      }
    },

    get activeFilterTags(): TagCount[] {
      const selectedLower = this.selectedTag.toLowerCase();
      return (this.allTags || []).filter(
        (t) => t.count > 0 || (Boolean(selectedLower) && t.tag.toLowerCase() === selectedLower),
      );
    },

    get availableTagsToAdd(): TagCount[] {
      const current = new Set((this.noteTags || []).map((t) => t.toLowerCase()));
      return (this.allTags || []).filter((t) => !current.has(t.tag.toLowerCase()));
    },

    isNsfwTag(tag: string): boolean {
      return String(tag || "").toLowerCase() === "nsfw";
    },

    hasNsfwTag(tags: string[]): boolean {
      return Array.isArray(tags) && tags.some((t) => this.isNsfwTag(t));
    },

    toggleTagFilter(tag: string) {
      if (!tag) return;
      this.selectedTag = this.selectedTag.toLowerCase() === tag.toLowerCase() ? "" : tag;
    },

    clearTagFilter() {
      this.selectedTag = "";
    },

    async addNoteTag(tag: string) {
      if (!this.notePath || !tag) return;
      const nextTags = [...(this.noteTags || []), tag];
      await this.updateNoteTags(nextTags);
      this.showTagPicker = false;
      if (this.isNsfwTag(tag) && !this.nsfwUnlocked) {
        const first = this.findFirstFile(this.tree);
        if (first) {
          await this.loadNote(first.path, false);
        } else {
          this.notePath = "";
          this.noteTitle = "";
          this.noteContent = "";
          this.noteUpdatedAt = null;
          this.noteTags = [];
          this.isDirty = false;
        }
        this.showToast("🔒 Notiz als NSFW markiert und ausgeblendet");
      }
    },

    async removeNoteTag(tag: string) {
      if (!this.notePath || !tag) return;
      const target = tag.toLowerCase();
      const nextTags = (this.noteTags || []).filter((t) => t.toLowerCase() !== target);
      await this.updateNoteTags(nextTags);
    },

    async updateNoteTags(nextTags: string[]) {
      if (!this.notePath) return;
      if (this.isDirty) {
        await this.saveCurrentNote();
      }

      this.isSaving = true;
      try {
        const res = await fetch("./api/notes/tags", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: this.notePath,
            tags: nextTags,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          note?: { content: string; tags?: string[]; updatedAt: string | number };
        };
        if (!res.ok) {
          throw new Error(data.error || "HTTP " + res.status);
        }
        if (data.note) {
          this.noteContent = data.note.content;
          this.noteTags = data.note.tags || [];
          this.noteUpdatedAt = data.note.updatedAt;
          this.isDirty = false;
          this.detectRecipe(this.noteContent);
        }
        await Promise.all([this.refreshTree(), this.refreshTags()]);
        this.showToast("✓ Tags aktualisiert");
      } catch (err) {
        this.showToast("Fehler beim Aktualisieren der Tags: " + (err instanceof Error ? err.message : "Unbekannt"));
      } finally {
        this.isSaving = false;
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

    async loadNote(path: string, checkDirty = true): Promise<boolean> {
      if (!path) return false;
      this.stopSpeakingNote();
      if (checkDirty && this.isDirty) {
        const confirmSwitch = confirm("Du hast ungespeicherte Änderungen. Möchtest du trotzdem wechseln?");
        if (!confirmSwitch) return false;
      }

      this.isLoading = true;
      try {
        const res = await fetch(`./api/notes?path=${encodeURIComponent(path)}`);
        if (res.status === 403) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          if (errData.error === "NSFW_LOCKED" && checkDirty) {
            this.openNsfwUnlockModal(path);
          }
          return false;
        }
        if (res.ok) {
          const data = (await res.json()) as {
            note: { path: string; title: string; content: string; updatedAt: string | number; tags?: string[] };
          };
          this.notePath = data.note.path;
          this.noteTitle = data.note.title;
          this.noteContent = data.note.content;
          this.noteUpdatedAt = data.note.updatedAt;
          this.noteTags = data.note.tags || [];
          this.showTagPicker = false;
          this.isDirty = false;
          this.activePath = data.note.path;

          this.recipeBaseServings = null;
          this.recipeCurrentServings = null;
          this.detectRecipe(data.note.content);

          const parts = path.split("/");
          parts.pop();
          let currentAcc = "";
          for (const part of parts) {
            currentAcc = currentAcc ? `${currentAcc}/${part}` : part;
            if (!this.expandedFolders.includes(currentAcc)) {
              this.expandedFolders = [...this.expandedFolders, currentAcc];
            }
          }
          return true;
        }
        return false;
      } catch (err) {
        this.showToast("Fehler beim Laden der Notiz: " + (err instanceof Error ? err.message : "Unbekannt"));
        return false;
      } finally {
        this.isLoading = false;
      }
    },

    markDirty() {
      this.isDirty = true;
      this.detectRecipe(this.noteContent);
    },

    async copyNoteLink() {
      if (!this.notePath) return;
      const label = this.noteTitle ||
        this.notePath.split("/").pop()?.replace(/\.md$/i, "") ||
        "Notiz";
      const encodedPath = this.notePath
        .split("/")
        .map((part) => encodeURIComponent(part))
        .join("/");
      const markdownLink = `[${label}](?note=${encodedPath})`;

      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(markdownLink);
          this.showToast("✓ Link kopiert: " + markdownLink);
          return;
        }
      } catch {
        // Fallback below
      }
      prompt("Markdown-Link kopieren:", markdownLink);
    },

    openPrintView() {
      if (!this.notePath) return;
      const printWin = globalThis.open("", "_blank");
      if (!printWin) {
        this.showToast("Popup-Blocker hat die Druckansicht blockiert.");
        return;
      }

      const escapeAttr = (value: string): string =>
        value
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");

      const title = this.noteTitle ||
        this.notePath.split("/").pop()?.replace(/\.md$/i, "") ||
        "Notiz";
      const renderedHtml = this.renderMarkdown(this.noteContent, this.recipeCurrentServings);
      const baseUri = document.baseURI || globalThis.location.href;

      const htmlDoc = [
        "<!DOCTYPE html>",
        '<html data-theme="corvus" lang="de">',
        "<head>",
        `<base href="${escapeAttr(baseUri)}" />`,
        '<meta charset="UTF-8" />',
        '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
        `<title>${escapeAttr(title)} – Druckansicht</title>`,
        '<link href="./static/styles.css" rel="stylesheet" />',
        "</head>",
        '<body class="notemate-print-page antialiased">',
        '<header class="no-print sticky top-0 z-10 bg-base-100/95 backdrop-blur border-b border-base-300 px-4 py-2.5 flex items-center justify-between gap-3">',
        `<div class="text-sm font-semibold truncate">${escapeAttr(title)}</div>`,
        '<div class="flex items-center gap-2">',
        '<button id="notemate-print-btn" type="button" class="btn btn-primary btn-sm gap-1.5">🖨️ Drucken</button>',
        '<button id="notemate-close-btn" type="button" class="btn btn-ghost btn-sm">Schließen</button>',
        "</div>",
        "</header>",
        '<main class="notemate-print-sheet">',
        `<article class="prose prose-base markdown-body max-w-none">${renderedHtml}</article>`,
        "</main>",
        "</body>",
        "</html>",
      ].join("\n");

      printWin.document.open();
      printWin.document.write(htmlDoc);
      printWin.document.close();

      printWin.document.getElementById("notemate-print-btn")?.addEventListener("click", () => {
        printWin.focus();
        printWin.print();
      });
      printWin.document.getElementById("notemate-close-btn")?.addEventListener("click", () => {
        printWin.close();
      });
    },

    async saveCurrentNote() {
      if (!this.notePath) return;

      this.isSaving = true;
      try {
        const res = await fetch("./api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: this.notePath,
            content: this.noteContent,
          }),
        });

        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }

        const data = (await res.json()) as {
          note: { content?: string; tags?: string[]; updatedAt: string | number };
        };
        if (data.note?.content) {
          this.noteContent = data.note.content;
          this.noteTags = data.note.tags || [];
          this.detectRecipe(this.noteContent);
        }
        this.noteUpdatedAt = data.note.updatedAt;
        this.isDirty = false;
        this.showToast("✓ Notiz formatiert & gespeichert");
        await Promise.all([this.refreshTree(), this.refreshTags()]);
      } catch (err) {
        this.showToast("Fehler beim Speichern: " + (err instanceof Error ? err.message : "Unbekannt"));
      } finally {
        this.isSaving = false;
      }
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

    handlePaste(event: ClipboardEvent, editor?: MarkdownEditorController) {
      const items = event.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            this.uploadAndInsertImage(file, editor ?? noteEditor ?? (event.target as HTMLTextAreaElement | null));
            return;
          }
        }
      }
    },

    handleDrop(event: DragEvent, editor?: MarkdownEditorController) {
      const files = event.dataTransfer?.files;
      if (!files || files.length === 0) return;

      for (let i = 0; i < files.length; i++) {
        if (files[i].type.startsWith("image/")) {
          event.preventDefault();
          this.uploadAndInsertImage(files[i], editor ?? noteEditor ?? (event.target as HTMLTextAreaElement | null));
          return;
        }
      }
    },

    uploadAndInsertImage(file: File, target: MarkdownEditorController | HTMLTextAreaElement | null) {
      this.showToast("🖼️ Lade Bild hoch...");

      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const dataUrl = e.target?.result;
          if (typeof dataUrl !== "string") return;
          const res = await fetch("./api/attachments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filename: file.name || "pasted_image.png",
              dataUrl,
              notePath: this.notePath,
            }),
          });

          if (!res.ok) {
            throw new Error("HTTP " + res.status);
          }

          const data = (await res.json()) as { markdown: string };
          this.insertTextAtCursor(target, `\n${data.markdown}\n`);
          this.markDirty();
          this.showToast("✓ Bild eingefügt");
        } catch (err) {
          this.showToast("Fehler beim Einfügen des Bildes: " + (err instanceof Error ? err.message : "Unbekannt"));
        }
      };
      reader.readAsDataURL(file);
    },

    insertTextAtCursor(target: MarkdownEditorController | HTMLTextAreaElement | null, text: string) {
      if (!target) {
        this.noteContent += text;
        return;
      }

      if ("insertAtCursor" in target) {
        target.insertAtCursor(text);
        return;
      }

      const start = target.selectionStart || 0;
      const end = target.selectionEnd || 0;
      const current = this.noteContent;

      this.noteContent = current.substring(0, start) + text + current.substring(end);

      this.$nextTick(() => {
        target.focus();
        target.setSelectionRange(start + text.length, start + text.length);
      });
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

    detectRecipe(content: string) {
      if (!content) {
        this.recipeBaseServings = null;
        this.recipeCurrentServings = null;
        return;
      }
      const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!fmMatch) {
        this.recipeBaseServings = null;
        this.recipeCurrentServings = null;
        return;
      }
      const servingsMatch = fmMatch[1].match(/(?:servings|portionen|portions|menge|yield):\s*(\d+(?:[.,]\d+)?)/i);
      if (servingsMatch) {
        const base = parseFloat(servingsMatch[1].replace(",", "."));
        if (!isNaN(base) && base > 0) {
          if (this.recipeBaseServings !== base) {
            this.recipeBaseServings = base;
            this.recipeCurrentServings = base;
          }
          return;
        }
      }
      this.recipeBaseServings = null;
      this.recipeCurrentServings = null;
    },

    incrementServings() {
      const current = typeof this.recipeCurrentServings === "number"
        ? this.recipeCurrentServings
        : parseFloat(String(this.recipeCurrentServings ?? "")) || this.recipeBaseServings || 1;
      this.recipeCurrentServings = Math.round((current + 1) * 10) / 10;
    },

    decrementServings() {
      const current = typeof this.recipeCurrentServings === "number"
        ? this.recipeCurrentServings
        : parseFloat(String(this.recipeCurrentServings ?? "")) || this.recipeBaseServings || 1;
      if (current > 1) {
        this.recipeCurrentServings = Math.round((current - 1) * 10) / 10;
      }
    },

    resetServings() {
      this.recipeCurrentServings = this.recipeBaseServings;
    },

    formatNumber(val: number): string {
      if (Math.abs(val - Math.round(val)) < 0.005) {
        return Math.round(val).toString();
      }
      const rounded = (Math.round(val * 100) / 100).toFixed(2).replace(/\.?0+$/, "");
      return rounded.replace(".", ",");
    },

    scaleQuantityString(str: string, multiplier: number): string {
      if (!str) return str;
      const clean = str.replace(/\*/g, "").trim();

      const fracMatch = clean.match(/^(\d+)\/(\d+)$/);
      if (fracMatch) {
        const val = parseInt(fracMatch[1], 10) / parseInt(fracMatch[2], 10);
        return this.formatNumber(val * multiplier);
      }

      const mixedFracMatch = clean.match(/^(\d+)\s+(\d+)\/(\d+)$/);
      if (mixedFracMatch) {
        const val = parseInt(mixedFracMatch[1], 10) +
          parseInt(mixedFracMatch[2], 10) / parseInt(mixedFracMatch[3], 10);
        return this.formatNumber(val * multiplier);
      }

      const rangeMatch = clean.match(/^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)$/);
      if (rangeMatch) {
        const v1 = parseFloat(rangeMatch[1].replace(",", "."));
        const v2 = parseFloat(rangeMatch[2].replace(",", "."));
        return `${this.formatNumber(v1 * multiplier)} - ${this.formatNumber(v2 * multiplier)}`;
      }

      const hasDigits = /\d/.test(clean);
      if (!hasDigits) return str;

      return clean.replace(/(\d+(?:[.,]\d+)?)/g, (match) => {
        const num = parseFloat(match.replace(",", "."));
        if (isNaN(num)) return match;
        return this.formatNumber(num * multiplier);
      });
    },

    scaleIngredientsTable(content: string, multiplier: number): string {
      if (!multiplier || multiplier === 1) return content;

      const lines = content.split("\n");
      let tableStart = -1;
      let delimiterIdx = -1;
      let tableEnd = -1;

      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i].trim();
        const nextLine = lines[i + 1].trim();

        if (line.includes("|") && /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(nextLine)) {
          tableStart = i;
          delimiterIdx = i + 1;
          break;
        }
      }

      if (tableStart === -1 || delimiterIdx === -1) {
        return content;
      }

      for (let i = delimiterIdx + 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || !line.includes("|")) {
          tableEnd = i;
          break;
        }
      }
      if (tableEnd === -1) {
        tableEnd = lines.length;
      }

      const headerLine = lines[tableStart];
      const hasOuterPipes = headerLine.trim().startsWith("|") && headerLine.trim().endsWith("|");
      const rawHeaders = hasOuterPipes ? headerLine.trim().slice(1, -1).split("|") : headerLine.split("|");
      const headers = rawHeaders.map((h) => h.trim().toLowerCase());

      let qtyCol = headers.findIndex((h) => /^(?:menge|amount|qty|anzahl|portionen?)$/i.test(h));
      if (qtyCol === -1) {
        qtyCol = headers.findIndex((h) => /(?:menge|amount|qty|anzahl)/i.test(h));
      }

      if (qtyCol === -1 && delimiterIdx + 1 < tableEnd) {
        const firstRow = lines[delimiterIdx + 1].trim();
        const firstCells = hasOuterPipes ? firstRow.slice(1, -1).split("|") : firstRow.split("|");
        for (let c = 0; c < firstCells.length; c++) {
          if (/^\s*\d+(?:[.,]\d+)?\s*$/.test(firstCells[c])) {
            qtyCol = c;
            break;
          }
        }
      }

      if (qtyCol === -1) return content;

      for (let i = delimiterIdx + 1; i < tableEnd; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        if (!trimmed) continue;

        const rowHasOuterPipes = trimmed.startsWith("|") && trimmed.endsWith("|");
        const rawCells = rowHasOuterPipes ? trimmed.slice(1, -1).split("|") : line.split("|");

        if (qtyCol < rawCells.length) {
          const orig = rawCells[qtyCol].trim();
          const scaled = this.scaleQuantityString(orig, multiplier);
          if (scaled !== orig) {
            rawCells[qtyCol] = ` **${scaled}** `;
            lines[i] = rowHasOuterPipes ? `|${rawCells.join("|")}|` : rawCells.join("|");
          }
        }
      }

      return lines.join("\n");
    },

    get renderedMarkdown(): string {
      return this.renderMarkdown(this.noteContent, this.recipeCurrentServings);
    },

    enableTaskCheckboxes(html: string): string {
      if (!html) return "";
      let idx = 0;
      return html.replace(/<input\b([^>]*type=["']checkbox["'][^>]*)>/gi, (_m, attrs: string) => {
        const cleaned = String(attrs)
          .replace(/\s+disabled(?:=["'][^"']*["'])?/gi, "")
          .trim();
        const taskIdx = idx++;
        return `<input ${cleaned} data-task-index="${taskIdx}" class="checkbox checkbox-xs align-middle mr-1.5 cursor-pointer" />`;
      });
    },

    toggleMarkdownTask(markdown: string, targetIndex: number): string {
      if (!markdown || targetIndex < 0) return markdown;
      const lines = markdown.split("\n");
      let currentIdx = 0;
      let inFence = false;
      let inFrontmatter = lines[0]?.trim() === "---";

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        if (i > 0 && inFrontmatter) {
          if (trimmed === "---") inFrontmatter = false;
          continue;
        }
        if (inFrontmatter) continue;

        if (/^(?:```|~~~)/.test(trimmed)) {
          inFence = !inFence;
          continue;
        }
        if (inFence) continue;

        const match = line.match(/^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\].*)$/);
        if (!match) continue;

        if (currentIdx === targetIndex) {
          const nextMark = match[2].toLowerCase() === "x" ? " " : "x";
          lines[i] = `${match[1]}${nextMark}${match[3]}`;
          return lines.join("\n");
        }
        currentIdx += 1;
      }

      return markdown;
    },

    async handlePreviewClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      const checkbox = target?.closest?.("[data-task-index]");
      if (checkbox) {
        const idx = parseInt(checkbox.getAttribute("data-task-index") || "", 10);
        if (!isNaN(idx) && this.notePath) {
          const nextContent = this.toggleMarkdownTask(this.noteContent, idx);
          if (nextContent !== this.noteContent) {
            this.noteContent = nextContent;
            await this.saveCurrentNote();
          }
        }
        return;
      }

      const btn = target?.closest?.("[data-copy-code]");
      if (!btn) return;
      const codeEl = btn.closest(".relative")?.querySelector("pre code");
      const rawText = codeEl?.textContent ?? "";
      if (!rawText) return;

      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(rawText);
          const prev = btn.textContent;
          btn.textContent = "✓ Kopiert";
          setTimeout(() => {
            btn.textContent = prev || "📋 Kopieren";
          }, 1500);
          return;
        }
      } catch {
        // Fallback below
      }
      prompt("Code kopieren:", rawText);
    },

    renderMarkdown(content: string, servings?: number | string | null): string {
      if (!content) return "";
      let processed = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");

      const rawServings = typeof servings !== "undefined" ? servings : this.recipeCurrentServings;
      const currentServings = typeof rawServings === "number" ? rawServings : parseFloat(String(rawServings ?? ""));

      if (
        this.recipeBaseServings &&
        !isNaN(currentServings) &&
        currentServings > 0 &&
        currentServings !== this.recipeBaseServings
      ) {
        const multiplier = currentServings / this.recipeBaseServings;
        processed = this.scaleIngredientsTable(processed, multiplier);
      }

      const normalized = processed
        .replace(/(\!\[.*?\]\()(?:\/|\.\/)?attachments\/([^)]+)(\))/g, "$1./attachments/$2$3")
        .replace(/(<img\s+[^>]*src=["'])(?:\/|\.\/)?attachments\/([^"']+)(["'])/gi, "$1./attachments/$2$3");

      if (win.marked?.parse) {
        return this.enableTaskCheckboxes(win.marked.parse(normalized));
      }
      return normalized.replace(/\n/g, "<br>");
    },

    get charCount(): number {
      return this.noteContent ? this.noteContent.length : 0;
    },

    get wordCount(): number {
      if (!this.noteContent) return 0;
      return this.noteContent.trim().split(/\s+/).filter(Boolean).length;
    },

    formatDate(timestamp: string | number | null): string {
      if (!timestamp) return "";
      return new Date(timestamp).toLocaleString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    },

    async switchAppMode(mode: string) {
      if (mode !== "notes" && mode !== "kanban" && mode !== "collections" && mode !== "mail") return;
      this.appMode = mode;
      this.mobileMenuOpen = false;
      if (mode === "kanban") {
        await this.refreshKanban();
      } else if (mode === "collections") {
        await this.refreshCollections();
      } else if (mode === "mail") {
        await this.refreshMailStatus();
        this.updateMailPreview();
      }
    },
  };
}
