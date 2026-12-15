/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { NotemateStore, TagCount } from "../types.ts";

/** Tag-Filter-, Tag-Bearbeitungs- und NSFW-Gate-Methoden für den Notizen-Store. */
export function createNotesTagsAndNsfwMethods(): ThisType<NotemateStore> {
  return {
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
  };
}
