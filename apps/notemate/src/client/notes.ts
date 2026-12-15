/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { createNotesEditorAndMediaMethods } from "./notes/editor-media.ts";
import { createNotesRecipeAndPreviewMethods } from "./notes/recipe-preview.ts";
import { createNotesTagsAndNsfwMethods } from "./notes/tags-nsfw.ts";
import { createNotesTreeAndCrudMethods } from "./notes/tree-crud.ts";
import { mergeDescriptors, type NotemateStore } from "./types.ts";

/** Kombiniert alle Notizen-Store-Slices unter Beibehaltung der Alpine-Getter-Deskriptoren. */
export function createNotesMethods(): ThisType<NotemateStore> {
  return mergeDescriptors(
    {},
    createNotesTagsAndNsfwMethods(),
    createNotesTreeAndCrudMethods(),
    createNotesEditorAndMediaMethods(),
    createNotesRecipeAndPreviewMethods(),
    {
      async switchAppMode(this: NotemateStore, mode: string) {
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
    },
  ) as ThisType<NotemateStore>;
}
