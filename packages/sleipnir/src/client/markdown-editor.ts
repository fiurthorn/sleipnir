/**
 * @project Sleipnir Stack / Client
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { addCursorAbove, addCursorBelow, defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap, selectNextOccurrence, selectSelectionMatches } from "@codemirror/search";
import { Compartment, EditorState, type Extension, Prec } from "@codemirror/state";
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  placeholder as cmPlaceholder,
  rectangularSelection,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";

export interface MarkdownEditorController {
  getValue(): string;
  setValue(value: string): void;
  insertAtCursor(text: string): void;
  setReadOnly(readOnly: boolean): void;
  openSearch(): void;
  focus(): void;
  destroy(): void;
}

export interface MarkdownEditorOptions {
  parent: HTMLElement;
  value?: string;
  placeholder?: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
  onSave?: () => void;
  onFormat?: () => void;
  onPaste?: (event: ClipboardEvent, controller: MarkdownEditorController) => void;
  onDrop?: (event: DragEvent, controller: MarkdownEditorController) => void;
}

const markdownHighlightStyle = HighlightStyle.define([
  { tag: tags.heading1, fontWeight: "700", fontSize: "1.25em" },
  { tag: tags.heading2, fontWeight: "700", fontSize: "1.12em" },
  { tag: tags.heading3, fontWeight: "600", fontSize: "1.05em" },
  { tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: "600" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through", opacity: "0.7" },
  { tag: tags.link, textDecoration: "underline", color: "var(--color-primary, #5e81ac)" },
  { tag: tags.url, color: "var(--color-info, #88c0d0)" },
  { tag: tags.monospace, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" },
  { tag: tags.quote, fontStyle: "italic", opacity: "0.8" },
  { tag: tags.meta, opacity: "0.65" },
  { tag: tags.comment, opacity: "0.6" },
]);

const sleipnirEditorTheme = EditorView.theme({
  "&": {
    height: "100%",
    width: "100%",
    fontSize: "0.875rem",
    backgroundColor: "transparent",
    color: "inherit",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    lineHeight: "1.625",
  },
  ".cm-content": {
    padding: "12px 12px",
    caretColor: "var(--color-base-content, currentColor)",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--color-base-content, currentColor) !important",
    borderLeftWidth: "2px",
  },
  ".cm-gutters": {
    backgroundColor: "color-mix(in oklab, currentColor 4%, transparent)",
    color: "color-mix(in oklab, currentColor 45%, transparent)",
    borderRight: "1px solid color-mix(in oklab, currentColor 10%, transparent)",
    userSelect: "none",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    padding: "0 8px 0 10px",
    minWidth: "2.25rem",
  },
  ".cm-foldGutter .cm-gutterElement": {
    padding: "0 4px",
    cursor: "pointer",
  },
  ".cm-activeLine": {
    backgroundColor: "color-mix(in oklab, currentColor 4%, transparent)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "color-mix(in oklab, currentColor 8%, transparent)",
  },
  ".cm-selectionBackground, ::selection": {
    backgroundColor: "color-mix(in oklab, var(--color-primary, #5e81ac) 28%, transparent) !important",
  },
  ".cm-panels": {
    backgroundColor: "var(--color-base-200, #eceff4)",
    color: "var(--color-base-content, inherit)",
    borderColor: "color-mix(in oklab, currentColor 14%, transparent)",
  },
  ".cm-panels.cm-panels-top": {
    borderBottom: "1px solid color-mix(in oklab, currentColor 14%, transparent)",
  },
  ".cm-search": {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "6px",
    padding: "6px 10px",
    fontSize: "0.75rem",
  },
  ".cm-search input, .cm-search button": {
    fontSize: "0.75rem",
    borderRadius: "4px",
  },
  ".cm-textfield": {
    backgroundColor: "var(--color-base-100, #ffffff)",
    color: "var(--color-base-content, inherit)",
    border: "1px solid color-mix(in oklab, currentColor 20%, transparent)",
    padding: "2px 6px",
  },
  ".cm-button": {
    backgroundImage: "none",
    backgroundColor: "color-mix(in oklab, currentColor 8%, transparent)",
    color: "inherit",
    border: "1px solid color-mix(in oklab, currentColor 18%, transparent)",
    padding: "2px 8px",
    cursor: "pointer",
  },
  ".cm-button:hover": {
    backgroundColor: "color-mix(in oklab, currentColor 15%, transparent)",
  },
});

function wrapSelection(view: EditorView, marker: string): boolean {
  const { state } = view;
  const range = state.selection.main;
  const selected = state.sliceDoc(range.from, range.to);
  const replacement = `${marker}${selected}${marker}`;
  view.dispatch({
    changes: { from: range.from, to: range.to, insert: replacement },
    selection: selected.length > 0
      ? { anchor: range.from + marker.length, head: range.from + marker.length + selected.length }
      : { anchor: range.from + marker.length },
  });
  return true;
}

export function createMarkdownEditor(options: MarkdownEditorOptions): MarkdownEditorController {
  const readOnlyCompartment = new Compartment();
  let suppressOnChange = false;

  const customKeymap = Prec.high(
    keymap.of([
      {
        key: "Mod-d",
        preventDefault: true,
        run: selectNextOccurrence,
      },
      {
        key: "Mod-Shift-l",
        preventDefault: true,
        run: selectSelectionMatches,
      },
      {
        key: "Mod-Alt-ArrowUp",
        preventDefault: true,
        run: addCursorAbove,
      },
      {
        key: "Mod-Alt-ArrowDown",
        preventDefault: true,
        run: addCursorBelow,
      },
      {
        key: "Mod-Shift-ArrowUp",
        preventDefault: true,
        run: addCursorAbove,
      },
      {
        key: "Mod-Shift-ArrowDown",
        preventDefault: true,
        run: addCursorBelow,
      },
      {
        key: "Mod-Shift-Alt-ArrowUp",
        preventDefault: true,
        run: addCursorAbove,
      },
      {
        key: "Mod-Shift-Alt-ArrowDown",
        preventDefault: true,
        run: addCursorBelow,
      },
      {
        key: "Mod-b",
        run: (view) => wrapSelection(view, "**"),
      },
      {
        key: "Mod-i",
        run: (view) => wrapSelection(view, "*"),
      },
      ...(options.onSave
        ? [{
          key: "Mod-s",
          preventDefault: true,
          run: () => {
            options.onSave?.();
            return true;
          },
        }]
        : []),
      ...(options.onFormat
        ? [{
          key: "Shift-Alt-f",
          preventDefault: true,
          run: () => {
            options.onFormat?.();
            return true;
          },
        }]
        : []),
      indentWithTab,
    ]),
  );

  let resolvedController: MarkdownEditorController | null = null;

  const extensions: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    foldGutter(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    syntaxHighlighting(markdownHighlightStyle),
    bracketMatching(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    search({ top: true }),
    EditorView.lineWrapping,
    markdown({ base: markdownLanguage }),
    sleipnirEditorTheme,
    readOnlyCompartment.of(EditorState.readOnly.of(Boolean(options.readOnly))),
    ...(options.placeholder ? [cmPlaceholder(options.placeholder)] : []),
    customKeymap,
    keymap.of([
      ...defaultKeymap,
      ...searchKeymap,
      ...historyKeymap,
      ...foldKeymap,
    ]),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged || suppressOnChange) {
        return;
      }
      options.onChange?.(update.state.doc.toString());
    }),
    EditorView.domEventHandlers({
      paste: (event) => {
        if (resolvedController) {
          options.onPaste?.(event, resolvedController);
        }
        return false;
      },
      drop: (event) => {
        if (resolvedController) {
          options.onDrop?.(event, resolvedController);
        }
        return false;
      },
    }),
  ];

  const view = new EditorView({
    doc: options.value ?? "",
    extensions,
    parent: options.parent,
  });

  const controller: MarkdownEditorController = {
    getValue(): string {
      return view.state.doc.toString();
    },

    setValue(nextValue: string): void {
      const current = view.state.doc.toString();
      if (current === nextValue) {
        return;
      }
      suppressOnChange = true;
      try {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: nextValue },
        });
      } finally {
        suppressOnChange = false;
      }
    },

    insertAtCursor(text: string): void {
      const { from, to } = view.state.selection.main;
      view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
      });
      view.focus();
    },

    setReadOnly(readOnly: boolean): void {
      view.dispatch({
        effects: readOnlyCompartment.reconfigure(EditorState.readOnly.of(readOnly)),
      });
    },

    openSearch(): void {
      openSearchPanel(view);
    },

    focus(): void {
      view.focus();
    },

    destroy(): void {
      view.destroy();
    },
  };

  resolvedController = controller;
  return controller;
}
