/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

interface MarkedGlobal {
  parse: (text: string, opts?: { gfm?: boolean; async?: boolean }) => string | Promise<string>;
}

const MAIL_READER_HEAD_INJECTION = '<meta name="color-scheme" content="light only">' +
  '<base target="_blank">' +
  "<style>:root{color-scheme:light only !important;}html,body{background-color:#ffffff;color:#1e242b;}</style>";

/**
 * Normalisiert fremdes E-Mail-HTML für den weißen Papier-Reader-Iframe:
 * erzwingt Light-Color-Scheme (verhindert schwarzen Iframe-Canvas bei Dark-OS),
 * deaktiviert Dark-Mode-Media-Queries der Mail, entfernt fehlerhafte viewport-Metas
 * und setzt `<base target="_blank">` für Links.
 */
export function prepareMailReaderHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) {
    return "";
  }

  let html = rawHtml
    .replace(/<meta\b[^>]*\bname\s*=\s*["']?(?:color-scheme|supported-color-schemes|viewport)["']?[^>]*>/gi, "")
    .replace(/@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)/gi, "@media not all and (prefers-color-scheme: dark)");

  if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(/<head\b[^>]*>/i, (match) => `${match}${MAIL_READER_HEAD_INJECTION}`);
    return html;
  }

  if (/<html\b[^>]*>/i.test(html)) {
    html = html.replace(/<html\b[^>]*>/i, (match) => `${match}<head>${MAIL_READER_HEAD_INJECTION}</head>`);
    return html;
  }

  return `<!DOCTYPE html><html><head>${MAIL_READER_HEAD_INJECTION}</head><body>${html}</body></html>`;
}

interface MermaidGlobal {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, text: string) => Promise<{ svg: string }>;
}

const win = globalThis as unknown as {
  marked?: MarkedGlobal;
  mermaid?: MermaidGlobal;
};

let mermaidInitialized = false;

export function ensureMermaidInitialized(): boolean {
  if (!win.mermaid) return false;
  if (!mermaidInitialized) {
    win.mermaid.initialize({
      startOnLoad: false,
      theme: "neutral",
      securityLevel: "strict",
      suppressErrorRendering: true,
      flowchart: { htmlLabels: false },
    });
    mermaidInitialized = true;
  }
  return true;
}

const FONT_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO = "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace";

const PAPER_TAG_STYLES: Record<string, string> = {
  h1:
    `font-family: Georgia, 'Times New Roman', serif; font-size: 24px; line-height: 1.3; font-weight: 700; color: #1e242b; margin: 0 0 16px 0; padding-bottom: 8px; border-bottom: 2px solid #c85a32;`,
  h2: `font-family: Georgia, 'Times New Roman', serif; font-size: 19px; line-height: 1.35; font-weight: 700; color: #1e242b; margin: 24px 0 12px 0;`,
  h3: `font-family: ${FONT_SANS}; font-size: 16px; line-height: 1.4; font-weight: 700; color: #1e242b; margin: 20px 0 8px 0;`,
  h4: `font-family: ${FONT_SANS}; font-size: 15px; line-height: 1.4; font-weight: 700; color: #4c566a; margin: 16px 0 8px 0;`,
  p: `margin: 0 0 18px 0; color: #1e242b; font-size: 15px; line-height: 1.65;`,
  a: `color: #5e81ac; text-decoration: underline;`,
  ul: `margin: 0 0 18px 0; padding-left: 22px; color: #1e242b; list-style-type: disc;`,
  ol: `margin: 0 0 18px 0; padding-left: 22px; color: #1e242b; list-style-type: decimal;`,
  li: `margin: 0 0 6px 0; line-height: 1.55;`,
  blockquote: `margin: 20px 0; padding: 10px 14px; border-left: 3px solid #c85a32; background-color: #f3f5f8; color: #4c566a; font-style: italic;`,
  pre:
    `margin: 20px 0; padding: 14px 16px; background-color: #f3f5f8; border: 1px solid #d8dee9; border-radius: 8px; font-family: ${FONT_MONO}; font-size: 13px; line-height: 1.5; color: #1e242b; white-space: pre-wrap; word-break: break-word; overflow-x: auto;`,
  code: `font-family: ${FONT_MONO}; font-size: 13px; background-color: #eceff4; color: #1e242b; padding: 1px 4px; border-radius: 3px;`,
  table: `width: 100%; border-collapse: collapse; margin: 0; font-size: 14px;`,
  th:
    `border-bottom: 2px solid #c85a32; border-right: 1px solid #d8dee9; background-color: #eceff4; padding: 10px 12px; text-align: left; font-weight: 700; color: #1e242b;`,
  td: `border-top: 1px solid #d8dee9; border-right: 1px solid #d8dee9; padding: 9px 12px; text-align: left; color: #1e242b; vertical-align: top;`,
  hr: `border: 0; border-top: 1px solid #d8dee9; margin: 22px 0;`,
  img: `display: block; max-width: 100%; height: auto; border: 0; margin: 18px 0; border-radius: 6px;`,
};

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function applyPaperInlineStyles(rawHtml: string): string {
  const styled = rawHtml.replace(/<(h1|h2|h3|h4|p|a|ul|ol|li|blockquote|pre|code|table|th|td|hr|img)(\s[^>]*)?>/gi, (match, tagName, attrs = "") => {
    const tag = String(tagName).toLowerCase();
    if (tag === "pre" && /class=["'][^"']*mermaid/i.test(attrs)) {
      return match;
    }
    let style = PAPER_TAG_STYLES[tag];
    if (!style) return match;
    if (tag === "th" || tag === "td") {
      const alignMatch = /\salign=(["'])(left|center|right)\1/i.exec(attrs);
      if (alignMatch) {
        style = style.replace(/text-align:\s*left;/i, `text-align: ${alignMatch[2].toLowerCase()};`);
      }
    }
    const existingStyleMatch = /\sstyle=(["'])([\s\S]*?)\1/i.exec(attrs);
    if (existingStyleMatch) {
      const merged = `${style} ${existingStyleMatch[2]}`.trim();
      const updatedAttrs = attrs.replace(existingStyleMatch[0], ` style="${escapeHtml(merged)}"`);
      return `<${tag}${updatedAttrs}>`;
    }
    return `<${tag}${attrs} style="${escapeHtml(style)}">`;
  });

  const withZebra = styled.replace(/<tbody>([\s\S]*?)<\/tbody>/gi, (_m, bodyContent: string) => {
    let rowIdx = 0;
    const striped = bodyContent.replace(/<tr>([\s\S]*?)<\/tr>/gi, (rowMatch, rowInner: string) => {
      const isEven = rowIdx % 2 === 1;
      rowIdx++;
      if (!isEven) return rowMatch;
      const updatedCells = rowInner.replace(/<td(\s[^>]*)style="([^"]*)"/gi, '<td$1style="$2 background-color: #f3f5f8;"');
      return `<tr>${updatedCells}</tr>`;
    });
    return `<tbody>${striped}</tbody>`;
  });

  const withTableWrapper = withZebra
    .replace(/<table(\s[^>]*)?>/gi, '<div style="margin: 22px 0; border: 1px solid #d8dee9; border-radius: 8px; overflow: hidden;"><table$1>')
    .replace(/<\/table>/gi, "</table></div>");

  return withTableWrapper.replace(
    /<pre([^>]*)><code([^>]*)style="[^"]*"([^>]*)>/gi,
    `<pre$1><code$2style="font-family: ${FONT_MONO}; font-size: 13px; background-color: transparent; color: #1e242b; padding: 0;"$3>`,
  );
}

export function extractMermaidBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  const regex = /```mermaid\s*\r?\n([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    blocks.push(match[1].trim());
  }
  return blocks;
}

export function renderMarkdownToPaperHtml(markdown: string, pastedImages: Record<string, string> = {}): string {
  if (!markdown.trim()) {
    return `<p style="margin: 0; color: #9ca3af; font-style: italic;">Vorschau erscheint hier beim Tippen…</p>`;
  }

  let idx = 0;
  const preprocessed = markdown.replace(/```mermaid\s*\r?\n([\s\S]*?)```/gi, (_full, code: string) => {
    const currentIdx = idx++;
    return `\n<div class="mermaid-slot my-4 p-2 border border-dashed border-[#d8dee9] bg-[#f3f5f8]" data-mermaid-idx="${currentIdx}"><pre class="mermaid">${
      escapeHtml(code.trim())
    }</pre></div>\n`;
  });

  let html = "";
  if (win.marked?.parse) {
    const parsed = win.marked.parse(preprocessed, { gfm: true, async: false });
    html = typeof parsed === "string" ? parsed : escapeHtml(markdown).replace(/\n/g, "<br>");
  } else {
    html = escapeHtml(markdown).replace(/\n/g, "<br>");
  }

  const withImages = html.replace(/src=(["'])cid:([^"']+)\1/gi, (full, quote: string, cid: string) => {
    const dataUrl = pastedImages[cid];
    return dataUrl ? `src=${quote}${dataUrl}${quote}` : full;
  });

  return applyPaperInlineStyles(withImages);
}

export async function blobToScaledPngDataUrl(blob: Blob, maxWidth = 1200): Promise<string> {
  const bitmapUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Eingefügtes Bild konnte nicht dekodiert werden"));
      el.src = bitmapUrl;
    });
    const ratio = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * ratio));
    const height = Math.max(1, Math.round(img.naturalHeight * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas-Kontext nicht verfügbar");
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function svgMarkupToPngBase64(svgMarkup: string): Promise<string> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, "image/svg+xml");
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.tagName.toLowerCase() !== "svg") {
    throw new Error("Ungültiges SVG");
  }

  const viewBox = svgEl.getAttribute("viewBox");
  const rawWidthAttr = svgEl.getAttribute("width") || "";
  const rawHeightAttr = svgEl.getAttribute("height") || "";
  let width = rawWidthAttr.includes("%") ? 0 : Number.parseFloat(rawWidthAttr);
  let height = rawHeightAttr.includes("%") ? 0 : Number.parseFloat(rawHeightAttr);

  if ((!width || !height) && viewBox) {
    const parts = viewBox.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      width = parts[2];
      height = parts[3];
    }
  }

  if (!width || !Number.isFinite(width)) width = 640;
  if (!height || !Number.isFinite(height)) height = 360;

  svgEl.setAttribute("width", String(width));
  svgEl.setAttribute("height", String(height));
  if (!svgEl.getAttribute("xmlns")) {
    svgEl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }

  const serialized = new XMLSerializer().serializeToString(svgEl);
  const bytes = new TextEncoder().encode(serialized);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const dataUrl = `data:image/svg+xml;base64,${btoa(binary)}`;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("SVG konnte nicht als Bild geladen werden"));
    el.src = dataUrl;
  });

  const scale = 1.5;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas-Kontext nicht verfügbar");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL("image/png");
}
