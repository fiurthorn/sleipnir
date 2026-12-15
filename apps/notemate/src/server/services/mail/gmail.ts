/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { type InlineCidAttachment, resolveInlineCidImages } from "./cid.ts";
import { buildRawMimeMessage, encodeBase64UrlBytes } from "./compose.ts";
import type {
  MailAccountStatus,
  MailActionInput,
  MailAttachmentMeta,
  MailBinaryAttachment,
  MailDetail,
  MailProviderPort,
  MailSummary,
  PreparedMailPayload,
  ReadMailInput,
  SearchMailInput,
  SendMailResult,
} from "./types.ts";

const GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailPart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: {
    attachmentId?: string;
    size?: number;
    data?: string;
  };
  parts?: GmailPart[];
}

interface GmailMessageResource {
  id?: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  payload?: GmailPart;
}

function resolveAccessToken(explicitToken?: string): string {
  return (
    explicitToken?.trim() ||
    Deno.env.get("GMAIL_ACCESS_TOKEN")?.trim() ||
    Deno.env.get("GOOGLE_ACCESS_TOKEN")?.trim() ||
    ""
  );
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  if (!Array.isArray(headers)) return "";
  const target = name.toLowerCase();
  const found = headers.find((h) => h.name?.toLowerCase() === target);
  return found?.value?.trim() ?? "";
}

function decodeBase64UrlBytes(raw: string): Uint8Array {
  if (!raw) return new Uint8Array(0);
  const normalized = raw.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  const padded = pad === 0 ? normalized : normalized + "=".repeat(4 - pad);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlUtf8(raw: string): string {
  if (!raw) return "";
  return new TextDecoder("utf-8", { fatal: false }).decode(decodeBase64UrlBytes(raw));
}

interface GmailInlineRef {
  cid: string;
  contentType: string;
  size: number;
  data?: string;
  attachmentId?: string;
}

function extractBodyAndAttachments(
  part: GmailPart | undefined,
  acc: { text: string; html: string; attachments: MailAttachmentMeta[]; inlineRefs: GmailInlineRef[] },
): void {
  if (!part) return;
  const mime = (part.mimeType || "").toLowerCase();
  const filename = part.filename?.trim() || "";
  const data = part.body?.data;
  const cid = getHeader(part.headers, "Content-ID").replace(/^<|>$/g, "");

  if (filename || (cid && mime.startsWith("image/"))) {
    const disposition = getHeader(part.headers, "Content-Disposition").toLowerCase();
    const isInline = disposition.startsWith("inline") || Boolean(cid);
    acc.attachments.push({
      filename: filename || cid || "inline-image",
      contentType: part.mimeType || "application/octet-stream",
      size: part.body?.size ?? 0,
      inline: isInline,
      ...(cid ? { cid } : {}),
    });
    if (cid && mime.startsWith("image/")) {
      acc.inlineRefs.push({
        cid,
        contentType: part.mimeType || "image/octet-stream",
        size: part.body?.size ?? 0,
        data,
        attachmentId: part.body?.attachmentId,
      });
    }
  } else if (mime === "text/plain" && data && !acc.text) {
    acc.text = decodeBase64UrlUtf8(data);
  } else if (mime === "text/html" && data && !acc.html) {
    acc.html = decodeBase64UrlUtf8(data);
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      extractBodyAndAttachments(child, acc);
    }
  }
}

async function gmailFetchJson<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(20_000),
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    if (res.status === 401 || res.status === 403) {
      throw new Error("Google Access-Token abgelaufen oder unzureichende Gmail-Berechtigung.");
    }
    throw new Error(`Gmail API Fehler (HTTP ${res.status}): ${errBody.slice(0, 200)}`);
  }

  return (await res.json()) as T;
}

export class GmailMailAdapter implements MailProviderPort {
  readonly account = "gmail" as const;

  getStatus(accessToken?: string): MailAccountStatus {
    const token = resolveAccessToken(accessToken);
    return {
      account: "gmail",
      configured: Boolean(token),
      label: "Gmail (REST API)",
      details: token ? "OAuth2 Access-Token verfügbar" : "Erwartet OAuth2 Access-Token (per Request oder GMAIL_ACCESS_TOKEN)",
    };
  }

  async search(input: SearchMailInput): Promise<MailSummary[]> {
    const token = resolveAccessToken(input.accessToken);
    if (!token) {
      throw new Error("Gmail Access-Token fehlt.");
    }

    const limit = Math.min(Math.max(input.limit ?? 15, 1), 50);
    const params = new URLSearchParams({ maxResults: String(limit) });
    const trimmedQuery = input.query.trim();
    const targetFolder = input.folder?.trim() || "INBOX";
    if (trimmedQuery) {
      params.set("q", trimmedQuery);
    }
    if (targetFolder === "INBOX" && !/\b(in|label):/i.test(trimmedQuery)) {
      params.set("labelIds", "INBOX");
    }

    const listRes = await gmailFetchJson<{ messages?: Array<{ id?: string }> }>(
      `${GMAIL_API_BASE}/messages?${params.toString()}`,
      token,
    );
    const ids = (listRes.messages ?? []).map((m) => m.id).filter((id): id is string => Boolean(id));
    if (ids.length === 0) return [];

    const metaParams = [
      "format=metadata",
      "metadataHeaders=Subject",
      "metadataHeaders=From",
      "metadataHeaders=To",
      "metadataHeaders=Date",
      "metadataHeaders=Message-ID",
    ].join("&");

    const details = await Promise.all(
      ids.map((id) =>
        gmailFetchJson<GmailMessageResource>(
          `${GMAIL_API_BASE}/messages/${encodeURIComponent(id)}?${metaParams}`,
          token,
        )
      ),
    );

    return details.map((msg) => {
      const headers = msg.payload?.headers;
      const labels = msg.labelIds ?? [];
      return {
        id: msg.id ?? "",
        account: "gmail",
        folder: "INBOX",
        threadId: msg.threadId,
        messageId: getHeader(headers, "Message-ID") || undefined,
        subject: getHeader(headers, "Subject") || "(Kein Betreff)",
        from: getHeader(headers, "From"),
        to: getHeader(headers, "To"),
        date: getHeader(headers, "Date"),
        snippet: msg.snippet ?? "",
        unread: labels.includes("UNREAD"),
        hasAttachments: false,
      };
    });
  }

  async getMessage(input: ReadMailInput): Promise<MailDetail> {
    const token = resolveAccessToken(input.accessToken);
    if (!token) {
      throw new Error("Gmail Access-Token fehlt.");
    }

    const msg = await gmailFetchJson<GmailMessageResource>(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(input.id)}?format=full`,
      token,
    );

    const headers = msg.payload?.headers;
    const labels = msg.labelIds ?? [];
    const extracted = {
      text: "",
      html: "",
      attachments: [] as MailAttachmentMeta[],
      inlineRefs: [] as GmailInlineRef[],
    };
    extractBodyAndAttachments(msg.payload, extracted);

    let htmlBody = extracted.html;
    if (htmlBody && htmlBody.toLowerCase().includes("cid:") && extracted.inlineRefs.length > 0) {
      const msgId = msg.id ?? input.id;
      const inlineAttachments: InlineCidAttachment[] = await Promise.all(
        extracted.inlineRefs.map(async (ref): Promise<InlineCidAttachment> => {
          if (ref.data) {
            return {
              cid: ref.cid,
              contentType: ref.contentType,
              content: decodeBase64UrlBytes(ref.data),
              size: ref.size,
            };
          }
          if (!ref.attachmentId || ref.size > 5 * 1024 * 1024) {
            return { cid: ref.cid, contentType: ref.contentType, size: ref.size };
          }
          try {
            const attRes = await gmailFetchJson<{ data?: string }>(
              `${GMAIL_API_BASE}/messages/${encodeURIComponent(msgId)}/attachments/${encodeURIComponent(ref.attachmentId)}`,
              token,
            );
            return {
              cid: ref.cid,
              contentType: ref.contentType,
              content: attRes.data ? decodeBase64UrlBytes(attRes.data) : undefined,
              size: ref.size,
            };
          } catch {
            return { cid: ref.cid, contentType: ref.contentType, size: ref.size };
          }
        }),
      );
      htmlBody = resolveInlineCidImages(htmlBody, inlineAttachments);
    }

    const refsRaw = getHeader(headers, "References");
    const references = refsRaw ? refsRaw.split(/\s+/).filter(Boolean) : undefined;

    return {
      id: msg.id ?? input.id,
      account: "gmail",
      folder: "INBOX",
      threadId: msg.threadId,
      messageId: getHeader(headers, "Message-ID") || undefined,
      subject: getHeader(headers, "Subject") || "(Kein Betreff)",
      from: getHeader(headers, "From"),
      to: getHeader(headers, "To"),
      cc: getHeader(headers, "Cc") || undefined,
      date: getHeader(headers, "Date"),
      snippet: msg.snippet ?? "",
      unread: labels.includes("UNREAD"),
      hasAttachments: extracted.attachments.some((a) => !a.inline),
      inReplyTo: getHeader(headers, "In-Reply-To") || undefined,
      references,
      textBody: extracted.text,
      htmlBody,
      attachments: extracted.attachments,
    };
  }

  async send(payload: PreparedMailPayload, accessToken?: string): Promise<SendMailResult> {
    const token = resolveAccessToken(accessToken);
    if (!token) {
      throw new Error("Gmail Access-Token fehlt.");
    }

    const rawBytes = buildRawMimeMessage(payload);
    const raw = encodeBase64UrlBytes(rawBytes);

    const res = await gmailFetchJson<{ id?: string; threadId?: string }>(
      `${GMAIL_API_BASE}/messages/send`,
      token,
      {
        method: "POST",
        body: JSON.stringify({
          raw,
          ...(payload.threadId ? { threadId: payload.threadId } : {}),
        }),
      },
    );

    return {
      account: "gmail",
      messageId: res.id ?? "",
      threadId: res.threadId,
    };
  }

  async performAction(input: Omit<MailActionInput, "action"> & { action: "delete" | "markRead" | "archive" }): Promise<void> {
    const token = resolveAccessToken(input.accessToken);
    if (!token) {
      throw new Error("Gmail Access-Token fehlt.");
    }

    if (input.action === "delete") {
      await gmailFetchJson<unknown>(
        `${GMAIL_API_BASE}/messages/${encodeURIComponent(input.id)}/trash`,
        token,
        { method: "POST" },
      );
      return;
    }

    const removeLabelIds = input.action === "markRead" ? ["UNREAD"] : ["INBOX"];
    await gmailFetchJson<unknown>(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(input.id)}/modify`,
      token,
      {
        method: "POST",
        body: JSON.stringify({ removeLabelIds }),
      },
    );
  }

  async fetchAttachments(input: ReadMailInput): Promise<MailBinaryAttachment[]> {
    const token = resolveAccessToken(input.accessToken);
    if (!token) {
      throw new Error("Gmail Access-Token fehlt.");
    }

    const msg = await gmailFetchJson<GmailMessageResource>(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(input.id)}?format=full`,
      token,
    );

    const refs: Array<{ filename: string; contentType: string; attachmentId?: string; data?: string }> = [];
    const collect = (part: GmailPart | undefined): void => {
      if (!part) return;
      const filename = part.filename?.trim() || "";
      if (filename && (part.body?.attachmentId || part.body?.data)) {
        refs.push({
          filename,
          contentType: part.mimeType || "application/octet-stream",
          attachmentId: part.body?.attachmentId,
          data: part.body?.data,
        });
      }
      if (Array.isArray(part.parts)) {
        for (const child of part.parts) {
          collect(child);
        }
      }
    };
    collect(msg.payload);

    const decodeB64Url = (raw: string): Uint8Array => {
      const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes;
    };

    const out: MailBinaryAttachment[] = [];
    for (const ref of refs) {
      let rawData = ref.data;
      if (!rawData && ref.attachmentId) {
        const res = await gmailFetchJson<{ data?: string }>(
          `${GMAIL_API_BASE}/messages/${encodeURIComponent(input.id)}/attachments/${encodeURIComponent(ref.attachmentId)}`,
          token,
        );
        rawData = res.data;
      }
      if (!rawData) continue;
      out.push({
        filename: ref.filename,
        contentType: ref.contentType,
        bytes: decodeB64Url(rawData),
      });
    }
    return out;
  }
}
