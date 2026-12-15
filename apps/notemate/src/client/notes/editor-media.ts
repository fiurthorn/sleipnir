/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { createMarkdownEditor, type MarkdownEditorController } from "@sleipnir/client";
import type { NotemateStore } from "../types.ts";

const win = globalThis as unknown as {
  showAlert?: (message: string, level?: string, timeout?: number) => void;
};

/** CodeMirror-Editor-Lifecycle, Laden/Speichern/Drucken und Clipboard/Drop-Bildupload. */
export function createNotesEditorAndMediaMethods(): ThisType<NotemateStore> {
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
  };
}
