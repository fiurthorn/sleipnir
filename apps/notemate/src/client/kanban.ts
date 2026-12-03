/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { KanbanBoardSummary, KanbanCard, NotemateStore } from "./types.ts";

interface MarkedGlobal {
  parse: (text: string) => string;
}

const win = globalThis as unknown as {
  marked?: MarkedGlobal;
};

export function createKanbanMethods(): ThisType<NotemateStore> {
  return {
    async refreshKanban() {
      await this.loadKanbanBoards();
      const targetId = this.activeKanbanBoardId || this.kanbanBoards[0]?.id;
      if (targetId) {
        await this.loadKanbanBoard(targetId);
      }
    },

    async loadKanbanBoards() {
      try {
        const res = await fetch("./api/kanban/boards");
        if (res.ok) {
          const data = (await res.json()) as { boards?: KanbanBoardSummary[] };
          this.kanbanBoards = data.boards || [];
          if (
            this.kanbanBoards.length > 0 &&
            !this.kanbanBoards.some((b) => b.id === this.activeKanbanBoardId)
          ) {
            this.activeKanbanBoardId = this.kanbanBoards[0].id;
          }
        }
      } catch (err) {
        console.error("Failed to load kanban boards:", err);
      }
    },

    async loadKanbanBoard(boardId: string) {
      if (!boardId) return;
      try {
        const params = new URLSearchParams();
        if (this.kanbanQuery.trim()) params.set("q", this.kanbanQuery.trim());
        if (this.kanbanTagFilter.trim()) {
          params.set("tag", this.kanbanTagFilter.trim());
        }
        const qs = params.toString();
        const url = `./api/kanban/boards/${encodeURIComponent(boardId)}${qs ? `?${qs}` : ""}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = (await res.json()) as {
            board: { id: string; title: string; columns?: string[]; cards?: KanbanCard[] };
            hiddenCount?: number;
            nsfwUnlocked?: boolean;
          };
          this.activeKanbanBoardId = data.board.id;
          this.kanbanBoardTitle = data.board.title;
          this.kanbanColumns = data.board.columns || [];
          this.kanbanCards = data.board.cards || [];
          this.kanbanHiddenCount = Number(data.hiddenCount || 0);
          this.nsfwUnlocked = Boolean(data.nsfwUnlocked);
          if (
            this.kanbanColumns.length > 0 &&
            !this.kanbanColumns.includes(this.activeKanbanColumn)
          ) {
            this.activeKanbanColumn = this.kanbanColumns[0];
          }
        }
      } catch (err) {
        console.error("Failed to load kanban board:", err);
      }
    },

    get kanbanBoardTags(): string[] {
      const seen = new Map<string, string>();
      for (const card of this.kanbanCards || []) {
        for (const tag of card.tags || []) {
          const key = String(tag).toLowerCase();
          if (!seen.has(key)) seen.set(key, tag);
        }
      }
      return [...seen.values()].sort((a, b) => a.localeCompare(b, "de", { sensitivity: "base" }));
    },

    getKanbanColumnCards(column: string): KanbanCard[] {
      return (this.kanbanCards || [])
        .filter((c) => c.column === column)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    },

    toggleKanbanTagFilter(tag: string) {
      if (!tag) return;
      this.kanbanTagFilter = this.kanbanTagFilter.toLowerCase() === tag.toLowerCase() ? "" : tag;
      void this.loadKanbanBoard(this.activeKanbanBoardId);
    },

    async createKanbanBoard() {
      const title = prompt("Name des neuen Kanban-Boards:");
      if (!title || !title.trim()) return;
      try {
        const res = await fetch("./api/kanban/boards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: title.trim() }),
        });
        const data = (await res.json()) as { error?: string; board?: { id: string } };
        if (!res.ok || !data.board) throw new Error(data.error || "HTTP " + res.status);
        this.activeKanbanBoardId = data.board.id;
        await this.refreshKanban();
        this.showToast("✓ Kanban-Board angelegt");
      } catch (err) {
        this.showToast("Fehler beim Erstellen des Boards: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    getKanbanCardSnapshot(): string {
      return JSON.stringify([
        this.kanbanCardFormTitle,
        this.kanbanCardFormColumn,
        this.kanbanCardFormDueDate,
        this.kanbanCardFormRecurrence,
        this.kanbanCardFormTags,
        this.kanbanCardFormDescription,
      ]);
    },

    kanbanRecurrenceLabel(recurrence: string): string {
      const labels: Record<string, string> = {
        weekly: "Wiederholt sich wöchentlich",
        monthly: "Wiederholt sich monatlich",
        quarterly: "Wiederholt sich quartalsweise",
        yearly: "Wiederholt sich jährlich",
      };
      return labels[recurrence] || "";
    },

    isKanbanCardDirty(): boolean {
      return this.kanbanCardModalOpen && this.getKanbanCardSnapshot() !== this.kanbanCardInitialSnapshot;
    },

    openKanbanCardModal(card: KanbanCard | null = null, defaultColumn = "") {
      if (card) {
        this.kanbanEditingCardId = card.id;
        this.kanbanCardFormTitle = card.title || "";
        this.kanbanCardFormColumn = card.column || this.kanbanColumns[0] || "Eingang";
        this.kanbanCardFormDueDate = card.dueDate || "";
        this.kanbanCardFormRecurrence = card.recurrence || "";
        this.kanbanCardRecurrencePickerOpen = Boolean(card.recurrence);
        this.kanbanCardFormTags = (card.tags || []).join(", ");
        this.kanbanCardFormDescription = card.description || "";
      } else {
        this.kanbanEditingCardId = "";
        this.kanbanCardFormTitle = "";
        this.kanbanCardFormColumn = defaultColumn ||
          this.activeKanbanColumn ||
          this.kanbanColumns[0] ||
          "Eingang";
        this.kanbanCardFormDueDate = "";
        this.kanbanCardFormRecurrence = "";
        this.kanbanCardRecurrencePickerOpen = false;
        this.kanbanCardFormTags = "";
        this.kanbanCardFormDescription = "";
      }
      this.kanbanCardInitialSnapshot = this.getKanbanCardSnapshot();
      this.kanbanCardModalOpen = true;
    },

    closeKanbanCardModal() {
      this.kanbanCardModalOpen = false;
      this.kanbanEditingCardId = "";
      this.kanbanCardInitialSnapshot = "";
    },

    async saveKanbanCard() {
      const title = this.kanbanCardFormTitle.trim();
      if (!title) {
        this.showToast("Fehler: Kartentitel darf nicht leer sein.");
        return;
      }
      const tags = this.kanbanCardFormTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const payload = {
        title,
        column: this.kanbanCardFormColumn,
        dueDate: this.kanbanCardFormDueDate ? this.kanbanCardFormDueDate : null,
        recurrence: this.kanbanCardFormDueDate && this.kanbanCardFormRecurrence ? this.kanbanCardFormRecurrence : null,
        tags,
        description: this.kanbanCardFormDescription || "",
      };

      try {
        const isEdit = Boolean(this.kanbanEditingCardId);
        const url = isEdit
          ? `./api/kanban/boards/${encodeURIComponent(this.activeKanbanBoardId)}/cards/${encodeURIComponent(this.kanbanEditingCardId)}`
          : `./api/kanban/boards/${encodeURIComponent(this.activeKanbanBoardId)}/cards`;
        const res = await fetch(url, {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
        this.closeKanbanCardModal();
        await this.refreshKanban();
        this.showToast(isEdit ? "✓ Karte aktualisiert" : "✓ Karte angelegt");
      } catch (err) {
        this.showToast("Fehler beim Speichern der Karte: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    async moveKanbanCard(cardId: string, targetColumn: string) {
      if (!cardId || !targetColumn) return;
      try {
        const url = `./api/kanban/boards/${encodeURIComponent(this.activeKanbanBoardId)}/cards/${encodeURIComponent(cardId)}`;
        const res = await fetch(url, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ column: targetColumn }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
        await this.refreshKanban();
      } catch (err) {
        this.showToast("Fehler beim Verschieben: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    async deleteKanbanCard(cardId: string) {
      if (!cardId || !confirm("Karte wirklich löschen?")) return;
      try {
        const url = `./api/kanban/boards/${encodeURIComponent(this.activeKanbanBoardId)}/cards/${encodeURIComponent(cardId)}`;
        const res = await fetch(url, { method: "DELETE" });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "HTTP " + res.status);
        }
        await this.refreshKanban();
        this.showToast("✓ Karte gelöscht");
      } catch (err) {
        this.showToast("Fehler beim Löschen: " + (err instanceof Error ? err.message : "Unbekannt"));
      }
    },

    handleKanbanDragStart(card: KanbanCard, event: DragEvent) {
      this.draggedCardId = card.id;
      if (event?.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", card.id);
      }
    },

    handleKanbanDragEnd() {
      this.draggedCardId = "";
      this.dragOverColumn = "";
    },

    handleKanbanDragOver(col: string, event: DragEvent) {
      event?.preventDefault?.();
      if (event?.dataTransfer) event.dataTransfer.dropEffect = "move";
      this.dragOverColumn = col;
    },

    handleKanbanDragLeave(col: string) {
      if (this.dragOverColumn === col) {
        this.dragOverColumn = "";
      }
    },

    async handleKanbanDrop(targetColumn: string, event: DragEvent) {
      event?.preventDefault?.();
      const cardId = this.draggedCardId || event?.dataTransfer?.getData("text/plain") || "";
      this.dragOverColumn = "";
      this.draggedCardId = "";
      if (!cardId || !targetColumn) return;
      const existing = (this.kanbanCards || []).find((c) => c.id === cardId);
      if (existing && existing.column === targetColumn) return;
      await this.moveKanbanCard(cardId, targetColumn);
    },

    isKanbanCardOverdue(card: KanbanCard): boolean {
      if (!card || !card.dueDate) return false;
      if (String(card.column || "").trim().toLowerCase() === "fertiggestellt") {
        return false;
      }
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      return card.dueDate < today;
    },

    renderKanbanMarkdown(text: string): string {
      if (!text) return "";
      if (win.marked?.parse) {
        return this.enableTaskCheckboxes(win.marked.parse(text));
      }
      return String(text).replace(/\n/g, "<br>");
    },

    async handleKanbanBodyClick(event: MouseEvent, card: KanbanCard | null = null) {
      const target = event.target as HTMLElement | null;
      const checkbox = target?.closest?.("[data-task-index]");
      if (checkbox && card) {
        const idx = parseInt(checkbox.getAttribute("data-task-index") || "", 10);
        if (!isNaN(idx)) {
          const nextDesc = this.toggleMarkdownTask(card.description || "", idx);
          if (nextDesc !== card.description) {
            card.description = nextDesc;
            try {
              const url = `./api/kanban/boards/${encodeURIComponent(this.activeKanbanBoardId)}/cards/${encodeURIComponent(card.id)}`;
              const res = await fetch(url, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ description: nextDesc }),
              });
              if (!res.ok) throw new Error("HTTP " + res.status);
            } catch (err) {
              this.showToast(
                "Fehler beim Speichern der Checkbox: " + (err instanceof Error ? err.message : "Unbekannt"),
              );
            }
          }
        }
        return;
      }

      const anchor = target?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href") || "";
      if (href.includes("?note=")) {
        event.preventDefault();
        const queryPart = href.split("?")[1] || "";
        const noteParam = new URLSearchParams(queryPart).get("note");
        if (noteParam) {
          this.appMode = "notes";
          void this.loadNote(noteParam);
        }
      }
    },
  };
}
