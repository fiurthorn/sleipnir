/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { NotemateStore } from "../types.ts";

interface MarkedGlobal {
  parse: (text: string) => string;
}

const win = globalThis as unknown as {
  marked?: MarkedGlobal;
};

/** Rezept-Portionsskalierung, Markdown-Vorschau, interaktive Checkboxes und Wort-/Zeichenzähler. */
export function createNotesRecipeAndPreviewMethods(): ThisType<NotemateStore> {
  return {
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
  };
}
