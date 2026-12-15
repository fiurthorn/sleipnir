/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Buffer } from "node:buffer";

export interface InlineCidAttachment {
  cid?: string;
  contentId?: string;
  contentType?: string;
  content?: Uint8Array;
  size?: number;
}

function normalizeCid(raw: string): string {
  return raw.trim().replace(/^<|>$/g, "").toLowerCase();
}

/** Ersetzt `cid:`-Referenzen im HTML-Body durch Data-URLs der eingebetteten Inline-Bilder. */
export function resolveInlineCidImages(
  html: string,
  attachments: ReadonlyArray<InlineCidAttachment>,
): string {
  if (!html || !html.toLowerCase().includes("cid:") || attachments.length === 0) {
    return html;
  }

  const maxInlineBytes = 5 * 1024 * 1024;
  const cidMap = new Map<string, string>();
  for (const att of attachments) {
    const rawCid = att.cid || att.contentId;
    if (!rawCid || !att.content || att.content.byteLength === 0) {
      continue;
    }
    if ((att.size ?? att.content.byteLength) > maxInlineBytes) {
      continue;
    }
    const contentType = (att.contentType || "application/octet-stream").split(";")[0].trim();
    if (!contentType.toLowerCase().startsWith("image/")) {
      continue;
    }
    const b64 = Buffer.from(att.content).toString("base64");
    cidMap.set(normalizeCid(rawCid), `data:${contentType};base64,${b64}`);
  }

  if (cidMap.size === 0) {
    return html;
  }

  return html
    .replace(
      /src=(?:(["'])cid:([^"']+)\1|cid:([^\s>"']+))/gi,
      (full, quote: string | undefined, qCid: string | undefined, uCid: string | undefined) => {
        const cid = qCid ?? uCid ?? "";
        const dataUrl = cidMap.get(normalizeCid(cid));
        if (!dataUrl) {
          return full;
        }
        const q = quote ?? '"';
        return `src=${q}${dataUrl}${q}`;
      },
    )
    .replace(/url\((["']?)cid:([^)"']+)\1\)/gi, (full, quote: string, cid: string) => {
      const dataUrl = cidMap.get(normalizeCid(cid));
      return dataUrl ? `url(${quote}${dataUrl}${quote})` : full;
    });
}
