/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { registerDialogSystem, registerMateSwitcher, registerSafeHtmlDirective, registerThemeStore } from "@sleipnir/client";
import { createCollectionsMethods } from "./collections.ts";
import { createKanbanMethods } from "./kanban.ts";
import { createMailMethods } from "./mail.ts";
import { createNotesMethods } from "./notes.ts";
import { createTtsMethods } from "./tts.ts";
import { type MailSummaryItem, mergeDescriptors, type NotemateAlpineInstance, type NotemateStore } from "./types.ts";

interface MarkedGlobal {
  use: (ext: {
    renderer: {
      code: (arg: { text: string; lang?: string }) => string;
    };
  }) => void;
}

interface HljsGlobal {
  getLanguage: (lang: string) => unknown;
  highlight: (text: string, opts: { language: string; ignoreIllegals?: boolean }) => { value: string };
  highlightAuto: (text: string) => { value: string };
}

const win = globalThis as unknown as {
  Alpine?: NotemateAlpineInstance;
  marked?: MarkedGlobal;
  hljs?: HljsGlobal;
};

function escapeCodeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function configureMarkedHighlight(): void {
  if (!win.marked) return;
  win.marked.use({
    renderer: {
      code({ text, lang }) {
        let highlighted = escapeCodeHtml(text);
        const hasHljs = Boolean(win.hljs);
        const validLang = lang && win.hljs?.getLanguage(lang) ? lang : null;

        if (hasHljs && win.hljs) {
          try {
            if (validLang) {
              highlighted = win.hljs.highlight(text, {
                language: validLang,
                ignoreIllegals: true,
              }).value;
            } else {
              highlighted = win.hljs.highlightAuto(text).value;
            }
          } catch {
            highlighted = escapeCodeHtml(text);
          }
        }

        const langBadge = lang
          ? `<span class="text-[10px] uppercase font-mono opacity-60 px-1.5 py-0.5 rounded bg-base-300/80 select-none">${escapeCodeHtml(lang)}</span>`
          : "";
        const copyBtn =
          `<button type="button" data-copy-code class="btn btn-ghost btn-xs h-6 min-h-0 px-2 text-[10px] font-mono bg-base-300/90 hover:bg-base-300 border border-base-content/15 opacity-80 md:opacity-0 md:group-hover:opacity-100 transition" title="Code kopieren">📋 Kopieren</button>`;
        const langClass = validLang ? ` language-${escapeCodeHtml(validLang)}` : "";

        return `<div class="relative group my-3"><pre class="hljs rounded-lg p-4 overflow-x-auto text-xs font-mono leading-relaxed"><code class="${langClass}">${highlighted}</code></pre><div class="absolute top-2 right-2 flex items-center gap-1.5">${langBadge}${copyBtn}</div></div>`;
      },
    },
  });
}
configureMarkedHighlight();

function createInitialState(Alpine: NotemateAlpineInstance): Partial<NotemateStore> {
  return {
    appMode: Alpine.$persist("notes").using(sessionStorage).as("notemate_app_mode_v1"),
    viewMode: Alpine.$persist(globalThis.innerWidth < 1024 ? "preview" : "split").as("notemate_view_mode_v1"),
    expandedFolders: Alpine.$persist<string[]>([]).using(sessionStorage).as("notemate_expanded_v1"),
    activePath: Alpine.$persist("").using(sessionStorage).as("notemate_active_path_v1"),
    activeKanbanBoardId: Alpine.$persist("projekte").using(sessionStorage).as("notemate_kanban_board_v1"),

    tree: [],
    notePath: "",
    noteTitle: "",
    noteContent: "",
    noteUpdatedAt: null,
    noteTags: [],
    isDirty: false,

    allTags: [],
    selectedTag: "",
    showTagPicker: false,

    nsfwUnlocked: false,
    nsfwHiddenCount: 0,
    nsfwModalOpen: false,
    pendingNsfwPath: "",

    moveModalOpen: false,
    moveSourcePath: "",
    moveTargetFolder: "",

    kanbanBoards: [],
    kanbanBoardTitle: "",
    kanbanColumns: ["Eingang", "Zurückgestellt", "In Bearbeitung", "Fertiggestellt"],
    kanbanCards: [],
    kanbanHiddenCount: 0,
    kanbanQuery: "",
    kanbanTagFilter: "",
    activeKanbanColumn: "Eingang",
    draggedCardId: "",
    dragOverColumn: "",
    kanbanCardModalOpen: false,
    kanbanEditingCardId: "",
    kanbanCardFormTitle: "",
    kanbanCardFormColumn: "Eingang",
    kanbanCardFormDueDate: "",
    kanbanCardFormRecurrence: "",
    kanbanCardRecurrencePickerOpen: false,
    kanbanCardFormTags: "",
    kanbanCardFormDescription: "",
    kanbanCardInitialSnapshot: "",

    recipeBaseServings: null,
    recipeCurrentServings: null,

    collectionsList: [],
    activeCollectionId: Alpine.$persist("").using(sessionStorage).as("notemate_collection_id_v1"),
    activeCollectionTitle: "",
    activeCollectionDescription: "",
    activeCollectionFields: [],
    collectionEntries: [],
    collectionQuery: "",
    collectionSortBy: "createdAt",
    collectionSortDir: "desc",
    collectionEntryModalOpen: false,
    collectionEditingEntryId: "",
    collectionEntryForm: {},
    collectionSchemaModalOpen: false,
    collectionSchemaEditMode: false,
    collectionSchemaTitle: "",
    collectionSchemaDescription: "",
    collectionSchemaFields: [],
    collectionFormError: "",

    mailAccount: Alpine.$persist("ionos").using(sessionStorage).as("notemate_mail_account_v1") as "ionos" | "gmail",
    mailAccountsStatus: [],
    mailGoogleClientId: "",
    mailGoogleLoading: false,
    mailGmailToken: Alpine.$persist("").using(sessionStorage).as("notemate_gmail_token_v1"),
    mailQuery: (() => {
      try {
        const acct = sessionStorage.getItem("notemate_mail_account_v1");
        const account = acct && JSON.parse(acct) === "gmail" ? "gmail" : "ionos";
        return sessionStorage.getItem(`notemate_mail_query_v1_${account}`) || "";
      } catch {
        return "";
      }
    })(),
    mailMessages: (() => {
      try {
        const acct = sessionStorage.getItem("notemate_mail_account_v1");
        const account = acct && JSON.parse(acct) === "gmail" ? "gmail" : "ionos";
        const raw = sessionStorage.getItem(`notemate_mail_messages_v1_${account}`);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? (parsed as MailSummaryItem[]) : [];
      } catch {
        return [] as MailSummaryItem[];
      }
    })(),
    mailSelected: null,
    mailViewMode: Alpine.$persist(globalThis.innerWidth < 1024 ? "edit" : "split").using(sessionStorage).as("notemate_mail_view_mode_v1") as
      | "edit"
      | "split"
      | "preview",
    mailReadFormat: "html",
    mailTo: Alpine.$persist("").using(sessionStorage).as("notemate_mail_to_v1"),
    mailCc: Alpine.$persist("").using(sessionStorage).as("notemate_mail_cc_v1"),
    mailSubject: Alpine.$persist("").using(sessionStorage).as("notemate_mail_subject_v1"),
    mailBody: Alpine.$persist("").using(sessionStorage).as("notemate_mail_body_v1"),
    mailReplyToId: "",
    mailReplyToSubject: "",
    mailRenderedHtml: "",
    mailSearchLoading: false,
    mailReadLoading: false,
    mailFormatting: false,
    mailSending: false,
    mailActionLoading: false,
    mailShowComposer: true,
    mailMobilePane: "list",
    mailHeadersExpanded: true,
    mailPastedImages: Alpine.$persist({}).using(sessionStorage).as("notemate_mail_pasted_images_v1") as Record<string, string>,
    mailPasteCounter: Alpine.$persist(0).using(sessionStorage).as("notemate_mail_paste_counter_v1"),
    mailChatOpen: Alpine.$persist(true).using(sessionStorage).as("notemate_mail_chat_open_v1"),
    mailEditorSplitPercent: Alpine.$persist(58).using(sessionStorage).as("notemate_mail_split_v1"),
    mailChatModels: [],
    mailChatModelId: Alpine.$persist("").using(sessionStorage).as("notemate_mail_chat_model_v1"),
    mailChatMessages: [],
    mailChatInput: "",
    mailChatLoading: false,
    _mailMermaidTimer: null,

    get currentNote() {
      const self = this as unknown as NotemateStore;
      return {
        path: self.notePath,
        title: self.noteTitle,
        content: self.noteContent,
        updatedAt: self.noteUpdatedAt,
        dirty: self.isDirty,
      };
    },
    mobileMenuOpen: false,
    isLoading: false,
    isSaving: false,
    isSpeakingNote: false,
    speechQueueTimer: null,
    toastMessage: null,
    toastTimeout: null,

    searchQuery: "",
    searchResults: [],
    isSearching: false,

    async init(this: NotemateStore) {
      await Promise.all([this.refreshTree(), this.refreshTags()]);

      const params = new URLSearchParams(globalThis.location.search || "");
      const modeParam = params.get("mode");
      if (modeParam === "notes" || modeParam === "kanban" || modeParam === "collections" || modeParam === "mail") {
        this.appMode = modeParam;
      }
      const linkedNote = params.get("note");
      if (linkedNote) {
        this.appMode = "notes";
        this.activePath = linkedNote;
      }

      if (this.activePath) {
        const loaded = await this.loadNote(this.activePath, false);
        if (!loaded) {
          this.activePath = "";
        }
      }

      if (this.appMode === "kanban") {
        await this.refreshKanban();
      } else if (this.appMode === "collections") {
        await this.refreshCollections();
      } else if (this.appMode === "mail") {
        await this.refreshMailStatus();
        this.updateMailPreview();
      }

      globalThis.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          if (this.collectionEntryModalOpen) {
            this.closeCollectionEntryModal();
            return;
          }
          if (this.collectionSchemaModalOpen) {
            this.closeCollectionSchemaModal();
            return;
          }
          if (this.moveModalOpen) {
            this.closeMoveModal();
            return;
          }
          if (this.kanbanCardModalOpen) {
            if (this.isKanbanCardDirty()) {
              this.showToast("Ungespeicherte Änderungen – bitte speichern oder Abbrechen klicken.");
              return;
            }
            this.closeKanbanCardModal();
            return;
          }
          if (this.nsfwModalOpen) {
            this.closeNsfwModal();
            return;
          }
          if (this.showTagPicker) {
            this.showTagPicker = false;
            return;
          }
          if (this.appMode === "notes" && (this.viewMode === "edit" || this.viewMode === "split")) {
            if (this.isDirty) {
              this.showToast("Ungespeicherte Änderungen – bitte erst speichern (Strg+S).");
              return;
            }
            this.viewMode = "preview";
            return;
          }
        }
        if ((e.ctrlKey || e.metaKey) && e.key === "s" && this.appMode === "notes") {
          e.preventDefault();
          void this.saveCurrentNote();
        }
      });
    },
  };
}

document.addEventListener("alpine:init", () => {
  const Alpine = win.Alpine;
  if (!Alpine) return;

  registerThemeStore(Alpine);
  registerDialogSystem(Alpine);
  registerMateSwitcher(Alpine);
  registerSafeHtmlDirective(Alpine);

  Alpine.data("notemate", () =>
    mergeDescriptors(
      createInitialState(Alpine),
      createNotesMethods(),
      createKanbanMethods(),
      createTtsMethods(),
      createCollectionsMethods(),
      createMailMethods(),
    ));
});
