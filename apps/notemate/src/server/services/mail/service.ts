/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { prepareOutgoingMail, renderMailPreview } from "./compose.ts";
import { GmailMailAdapter } from "./gmail.ts";
import { IonosMailAdapter } from "./ionos.ts";
import type {
  MailAccountId,
  MailAccountStatus,
  MailActionInput,
  MailActionResult,
  MailDetail,
  MailProviderPort,
  MailSummary,
  MermaidPngAttachment,
  ReadMailInput,
  SearchMailInput,
  SendMailInput,
  SendMailResult,
} from "./types.ts";

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export interface ReplyMailInput {
  account: MailAccountId;
  replyToMessageId: string;
  folder?: string;
  markdown: string;
  to?: string[];
  cc?: string[];
  subject?: string;
  mermaidPngs?: MermaidPngAttachment[];
  accessToken?: string;
}

export class MailService {
  private readonly adapters: Record<MailAccountId, MailProviderPort>;

  constructor(adapters?: Partial<Record<MailAccountId, MailProviderPort>>) {
    this.adapters = {
      ionos: adapters?.ionos ?? new IonosMailAdapter(),
      gmail: adapters?.gmail ?? new GmailMailAdapter(),
    };
  }

  private getAdapter(account: MailAccountId): MailProviderPort {
    const adapter = this.adapters[account];
    if (!adapter) {
      throw new Error(`Unbekannter Mail-Account: ${account}`);
    }
    return adapter;
  }

  getStatuses(gmailAccessToken?: string): MailAccountStatus[] {
    return [
      this.adapters.ionos.getStatus(),
      this.adapters.gmail.getStatus(gmailAccessToken),
    ];
  }

  search(input: SearchMailInput): Promise<MailSummary[]> {
    return this.getAdapter(input.account).search(input);
  }

  getMessage(input: ReadMailInput): Promise<MailDetail> {
    return this.getAdapter(input.account).getMessage(input);
  }

  preview(markdown: string, subject?: string): Promise<{ formattedMarkdown: string; htmlBody: string }> {
    return renderMailPreview(markdown, subject);
  }

  async send(input: SendMailInput): Promise<SendMailResult> {
    const prepared = await prepareOutgoingMail(input);
    return this.getAdapter(input.account).send(prepared, input.accessToken);
  }

  async reply(input: ReplyMailInput): Promise<SendMailResult> {
    const adapter = this.getAdapter(input.account);
    const original = await adapter.getMessage({
      account: input.account,
      id: input.replyToMessageId,
      folder: input.folder,
      accessToken: input.accessToken,
    });

    const targetTo = input.to && input.to.length > 0 ? input.to : [original.from].filter(Boolean);
    if (targetTo.length === 0) {
      throw new Error("Empfänger-Adresse für Antwort konnte nicht ermittelt werden.");
    }

    const baseSubject = original.subject || "(Kein Betreff)";
    const subject = input.subject?.trim() ||
      (/^re:/i.test(baseSubject) ? baseSubject : `Re: ${baseSubject}`);

    const references = [
      ...(original.references ?? []),
      ...(original.messageId ? [original.messageId] : []),
    ];

    const prepared = await prepareOutgoingMail({
      account: input.account,
      to: targetTo,
      cc: input.cc,
      subject,
      markdown: input.markdown,
      mermaidPngs: input.mermaidPngs,
      inReplyTo: original.messageId,
      references: references.length > 0 ? references : undefined,
      threadId: original.threadId,
      accessToken: input.accessToken,
    });

    return adapter.send(prepared, input.accessToken);
  }

  async performAction(input: MailActionInput): Promise<MailActionResult> {
    const adapter = this.getAdapter(input.account);

    if (input.action === "scanmateQueue") {
      if (!adapter.fetchAttachments) {
        throw new Error(`Anhang-Download für '${input.account}' nicht unterstützt.`);
      }
      const [detail, attachments] = await Promise.all([
        adapter.getMessage({
          account: input.account,
          id: input.id,
          folder: input.folder,
          accessToken: input.accessToken,
        }),
        adapter.fetchAttachments({
          account: input.account,
          id: input.id,
          folder: input.folder,
          accessToken: input.accessToken,
        }),
      ]);

      const pdfs = attachments.filter((a) => a.contentType.toLowerCase().includes("pdf") || /\.pdf$/i.test(a.filename));
      const images = attachments.filter((a) => /^image\/(jpeg|jpg|png|webp)$/i.test(a.contentType));
      if (pdfs.length === 0 && images.length === 0) {
        throw new Error("Keine PDF- oder Bild-Anhänge für ScanMate gefunden.");
      }

      const scanmateUrl = (Deno.env.get("SCANMATE_URL") ?? "http://localhost:3004").replace(/\/+$/, "");
      let queuedCount = 0;

      for (const pdf of pdfs) {
        const res = await fetch(`${scanmateUrl}/api/pending`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pdfBase64: bytesToBase64(pdf.bytes),
            label: `${detail.subject || "Mail"} – ${pdf.filename}`,
          }),
        });
        if (!res.ok) {
          throw new Error(`ScanMate Queue Fehler (HTTP ${res.status})`);
        }
        queuedCount++;
      }

      if (images.length > 0) {
        const pages = images.map((img) => `data:${img.contentType};base64,${bytesToBase64(img.bytes)}`);
        const res = await fetch(`${scanmateUrl}/api/pending`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pages,
            label: detail.subject || "Mail-Bilder",
          }),
        });
        if (!res.ok) {
          throw new Error(`ScanMate Queue Fehler (HTTP ${res.status})`);
        }
        queuedCount += images.length;
      }

      return {
        ok: true,
        account: input.account,
        action: input.action,
        id: input.id,
        queuedCount,
        message: `${queuedCount} Anhang/Anhänge an ScanMate-Queue übergeben.`,
      };
    }

    if (!adapter.performAction) {
      throw new Error(`Aktion '${input.action}' für '${input.account}' nicht unterstützt.`);
    }
    await adapter.performAction({
      account: input.account,
      id: input.id,
      action: input.action,
      folder: input.folder,
      accessToken: input.accessToken,
    });

    const labels: Record<"delete" | "markRead" | "archive", string> = {
      delete: "Nachricht gelöscht.",
      markRead: "Als gelesen markiert.",
      archive: "Nachricht archiviert.",
    };
    return {
      ok: true,
      account: input.account,
      action: input.action,
      id: input.id,
      message: labels[input.action],
    };
  }
}
