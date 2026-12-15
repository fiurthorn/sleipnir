/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Marked } from "marked";
import { formatMarkdown } from "../formatter.ts";
import type { MermaidPngAttachment, PreparedMailPayload, SendMailInput } from "./types.ts";

const FONT_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO = "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace";

const EMAIL_TAG_STYLES: Record<string, string> = {
  h1:
    `font-family: Georgia, 'Times New Roman', serif; font-size: 24px; line-height: 1.3; font-weight: 700; color: #1e242b; margin: 0 0 16px 0; padding-bottom: 8px; border-bottom: 2px solid #c85a32;`,
  h2: `font-family: Georgia, 'Times New Roman', serif; font-size: 19px; line-height: 1.35; font-weight: 700; color: #1e242b; margin: 24px 0 12px 0;`,
  h3: `font-family: ${FONT_SANS}; font-size: 16px; line-height: 1.4; font-weight: 700; color: #1e242b; margin: 20px 0 8px 0;`,
  h4: `font-family: ${FONT_SANS}; font-size: 15px; line-height: 1.4; font-weight: 700; color: #4c566a; margin: 16px 0 8px 0;`,
  p: `margin: 0 0 18px 0; color: #1e242b; font-size: 15px; line-height: 1.65;`,
  a: `color: #5e81ac; text-decoration: underline;`,
  ul: `margin: 0 0 18px 0; padding-left: 22px; color: #1e242b;`,
  ol: `margin: 0 0 18px 0; padding-left: 22px; color: #1e242b;`,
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
  img: `display: block; max-width: 100%; height: auto; border: 0; margin: 18px 0;`,
};

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function decodeBase64Bytes(rawBase64: string): Uint8Array {
  const cleaned = rawBase64.replace(/^data:image\/png;base64,/i, "").replace(/\s+/g, "");
  const bin = atob(cleaned);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function encodeBase64Bytes(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function encodeBase64UrlBytes(bytes: Uint8Array): string {
  return encodeBase64Bytes(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Replaces ```mermaid ... ``` fenced blocks with HTML placeholders or preview containers.
 */
function preprocessMermaidBlocks(
  markdown: string,
  mode: "preview" | "email",
  mermaidPngs: MermaidPngAttachment[],
): { processedMarkdown: string; plainTextMarkdown: string } {
  let idx = 0;
  const mermaidRegex = /```mermaid\s*\r?\n([\s\S]*?)```/gi;

  const processedMarkdown = markdown.replace(mermaidRegex, (_full, code: string) => {
    const currentIdx = idx++;
    if (mode === "preview") {
      return `\n<div class="mermaid-preview" data-mermaid-index="${currentIdx}"><pre class="mermaid">${escapeHtmlAttr(code.trim())}</pre></div>\n`;
    }

    const attachment = mermaidPngs[currentIdx];
    if (attachment) {
      const safeCid = escapeHtmlAttr(attachment.cid.replace(/[<>]/g, ""));
      const safeAlt = escapeHtmlAttr(attachment.alt || `Diagramm ${currentIdx + 1}`);
      return `\n<img src="cid:${safeCid}" alt="${safeAlt}" />\n`;
    }

    return `\n\`\`\`text\n${code.trim()}\n\`\`\`\n`;
  });

  let plainIdx = 0;
  const plainTextMarkdown = markdown.replace(mermaidRegex, () => {
    const currentIdx = plainIdx++;
    const attachment = mermaidPngs[currentIdx];
    const label = attachment?.alt || `Diagramm ${currentIdx + 1}`;
    return `[${label} – siehe angehängtes PNG]`;
  });

  return { processedMarkdown, plainTextMarkdown };
}

/**
 * Applies flat email-safe inline styles to rendered GFM HTML tags.
 * Keeps nested <code> inside <pre> clean without double background padding.
 */
function applyEmailInlineStyles(rawHtml: string): string {
  const styled = rawHtml.replace(/<(h1|h2|h3|h4|p|a|ul|ol|li|blockquote|pre|code|table|th|td|hr|img)(\s[^>]*)?>/gi, (match, tagName, attrs = "") => {
    const tag = String(tagName).toLowerCase();
    let style = EMAIL_TAG_STYLES[tag];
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
      const updatedAttrs = attrs.replace(existingStyleMatch[0], ` style="${escapeHtmlAttr(merged)}"`);
      return `<${tag}${updatedAttrs}>`;
    }
    return `<${tag}${attrs} style="${escapeHtmlAttr(style)}">`;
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

  // Avoid double padding/background on <code> inside <pre>
  return withTableWrapper.replace(
    /<pre([^>]*)><code([^>]*)style="[^"]*"([^>]*)>/gi,
    `<pre$1><code$2style="font-family: ${FONT_MONO}; font-size: 13px; background-color: transparent; color: #1e242b; padding: 0;"$3>`,
  );
}

/**
 * Wraps styled email HTML into an Outlook/Gmail-safe "sheet of paper" layout.
 */
export function wrapInPaperEmailLayout(innerHtml: string, subject?: string): string {
  const titleAttr = subject ? escapeHtmlAttr(subject) : "Nachricht";
  return [
    "<!DOCTYPE html>",
    `<html lang="de">`,
    "<head>",
    `<meta charset="UTF-8" />`,
    `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`,
    `<title>${titleAttr}</title>`,
    "</head>",
    `<body style="margin: 0; padding: 0; background-color: #e5e9f0; font-family: ${FONT_SANS}; color: #1e242b;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; background-color: #e5e9f0;">`,
    "<tr>",
    `<td align="left" style="padding: 20px 16px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 960px; border-collapse: collapse; background-color: #ffffff; border: 1px solid #d8dee9; border-bottom: 2px solid #c4ccd8;">`,
    "<tr>",
    `<td style="padding: 28px 32px; font-family: ${FONT_SANS}; font-size: 15px; line-height: 1.6; color: #1e242b; text-align: left;">`,
    innerHtml,
    "</td>",
    "</tr>",
    "</table>",
    "</td>",
    "</tr>",
    "</table>",
    "</body>",
    "</html>",
  ].join("\n");
}

/**
 * Formats markdown and renders a paper-styled HTML preview (keeping Mermaid blocks for client SVG rendering).
 */
export async function renderMailPreview(markdown: string, subject?: string): Promise<{
  formattedMarkdown: string;
  htmlBody: string;
}> {
  const formattedMarkdown = await formatMarkdown(markdown);
  const { processedMarkdown } = preprocessMermaidBlocks(formattedMarkdown, "preview", []);
  const gfmMarked = new Marked({ gfm: true, breaks: false });
  const rawHtml = gfmMarked.parse(processedMarkdown, { async: false }) as string;
  const inlineHtml = applyEmailInlineStyles(rawHtml);
  return {
    formattedMarkdown,
    htmlBody: wrapInPaperEmailLayout(inlineHtml, subject),
  };
}

/**
 * Prepares an outgoing email: formats GFM markdown, applies paper inline-CSS,
 * embeds Mermaid PNGs as cid: inline attachments, and generates plain-text fallback.
 */
export async function prepareOutgoingMail(input: SendMailInput): Promise<PreparedMailPayload> {
  const formattedMarkdown = await formatMarkdown(input.markdown);
  const mermaidPngs = input.mermaidPngs ?? [];
  const { processedMarkdown, plainTextMarkdown } = preprocessMermaidBlocks(
    formattedMarkdown,
    "email",
    mermaidPngs,
  );

  const gfmMarked = new Marked({ gfm: true, breaks: false });
  const rawHtml = gfmMarked.parse(processedMarkdown, { async: false }) as string;
  const inlineHtml = applyEmailInlineStyles(rawHtml);
  const htmlBody = wrapInPaperEmailLayout(inlineHtml, input.subject);

  const inlineImages = mermaidPngs.map((item, index) => ({
    cid: item.cid.replace(/[<>]/g, ""),
    filename: `diagram-${index + 1}.png`,
    contentType: "image/png" as const,
    bytes: decodeBase64Bytes(item.base64Png),
  }));

  return {
    to: input.to,
    cc: input.cc ?? [],
    bcc: input.bcc ?? [],
    subject: input.subject,
    formattedMarkdown,
    textBody: plainTextMarkdown.trim(),
    htmlBody,
    inlineImages,
    inReplyTo: input.inReplyTo,
    references: input.references,
    threadId: input.threadId,
  };
}

function encodeRfc2047Subject(value: string): string {
  if (/^[\x20-\x7E]*$/.test(value)) {
    return value;
  }
  const bytes = new TextEncoder().encode(value);
  return `=?UTF-8?B?${encodeBase64Bytes(bytes)}?=`;
}

function wrapBase64Lines(b64: string, lineLength = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += lineLength) {
    lines.push(b64.slice(i, i + lineLength));
  }
  return lines.join("\r\n");
}

/**
 * Builds an RFC-2822 MIME message (multipart/alternative + multipart/related for cid PNGs)
 * suitable for Gmail raw upload.
 */
export function buildRawMimeMessage(payload: PreparedMailPayload, fromAddress?: string): Uint8Array {
  const altBoundary = `=_alt_${crypto.randomUUID().replace(/-/g, "")}`;
  const relBoundary = `=_rel_${crypto.randomUUID().replace(/-/g, "")}`;
  const encoder = new TextEncoder();

  const headers: string[] = [
    ...(fromAddress ? [`From: ${fromAddress}`] : []),
    `To: ${payload.to.join(", ")}`,
    ...(payload.cc.length > 0 ? [`Cc: ${payload.cc.join(", ")}`] : []),
    ...(payload.bcc.length > 0 ? [`Bcc: ${payload.bcc.join(", ")}`] : []),
    `Subject: ${encodeRfc2047Subject(payload.subject)}`,
    `MIME-Version: 1.0`,
    ...(payload.inReplyTo ? [`In-Reply-To: ${payload.inReplyTo}`] : []),
    ...(payload.references && payload.references.length > 0 ? [`References: ${payload.references.join(" ")}`] : []),
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
  ];

  const textB64 = wrapBase64Lines(encodeBase64Bytes(encoder.encode(payload.textBody)));
  const htmlB64 = wrapBase64Lines(encodeBase64Bytes(encoder.encode(payload.htmlBody)));

  const parts: string[] = [
    ...headers,
    "",
    `--${altBoundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    textB64,
    "",
    `--${altBoundary}`,
  ];

  if (payload.inlineImages.length > 0) {
    parts.push(
      `Content-Type: multipart/related; boundary="${relBoundary}"`,
      "",
      `--${relBoundary}`,
      `Content-Type: text/html; charset="UTF-8"`,
      `Content-Transfer-Encoding: base64`,
      "",
      htmlB64,
      "",
    );

    for (const img of payload.inlineImages) {
      parts.push(
        `--${relBoundary}`,
        `Content-Type: ${img.contentType}; name="${img.filename}"`,
        `Content-Transfer-Encoding: base64`,
        `Content-ID: <${img.cid}>`,
        `Content-Disposition: inline; filename="${img.filename}"`,
        "",
        wrapBase64Lines(encodeBase64Bytes(img.bytes)),
        "",
      );
    }

    parts.push(`--${relBoundary}--`, "");
  } else {
    parts.push(
      `Content-Type: text/html; charset="UTF-8"`,
      `Content-Transfer-Encoding: base64`,
      "",
      htmlB64,
      "",
    );
  }

  parts.push(`--${altBoundary}--`, "");
  return encoder.encode(parts.join("\r\n"));
}
