/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Buffer } from "node:buffer";
import { resolveInlineCidImages } from "./cid.ts";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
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

interface IonosConfig {
  user: string;
  pass: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
}

function loadIonosConfig(): IonosConfig | null {
  const user = (Deno.env.get("IONOS_MAIL_USER") || Deno.env.get("IONOS_EMAIL") || "").trim();
  const pass = (Deno.env.get("IONOS_MAIL_PASSWORD") || "").trim();
  if (!user || !pass) {
    return null;
  }

  const imapHost = (Deno.env.get("IONOS_IMAP_HOST") || "imap.ionos.de").trim();
  const imapPort = Number(Deno.env.get("IONOS_IMAP_PORT") || "993") || 993;
  const smtpHost = (Deno.env.get("IONOS_SMTP_HOST") || "smtp.ionos.de").trim();
  const smtpPort = Number(Deno.env.get("IONOS_SMTP_PORT") || "465") || 465;

  return { user, pass, imapHost, imapPort, smtpHost, smtpPort };
}

function formatAddressList(
  entries: Array<{ name?: string; address?: string }> | undefined,
): string {
  if (!Array.isArray(entries) || entries.length === 0) return "";
  return entries
    .map((e) => (e.name ? `${e.name} <${e.address ?? ""}>` : (e.address ?? "")))
    .filter(Boolean)
    .join(", ");
}

function createImapClient(cfg: IonosConfig): ImapFlow {
  return new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: cfg.imapPort === 993,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    logger: false,
  });
}

export class IonosMailAdapter implements MailProviderPort {
  readonly account = "ionos" as const;

  getStatus(): MailAccountStatus {
    const cfg = loadIonosConfig();
    return {
      account: "ionos",
      configured: Boolean(cfg),
      label: "IONOS (IMAP/SMTP)",
      details: cfg
        ? `${cfg.user} via ${cfg.imapHost}:${cfg.imapPort} / ${cfg.smtpHost}:${cfg.smtpPort}`
        : "IONOS_MAIL_USER und IONOS_MAIL_PASSWORD in .env setzen",
    };
  }

  async search(input: SearchMailInput): Promise<MailSummary[]> {
    const cfg = loadIonosConfig();
    if (!cfg) {
      throw new Error("IONOS Mail-Zugangsdaten (IONOS_MAIL_USER / IONOS_MAIL_PASSWORD) fehlen.");
    }

    const folder = input.folder?.trim() || "INBOX";
    const limit = Math.min(Math.max(input.limit ?? 15, 1), 50);
    const client = createImapClient(cfg);

    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder);
      try {
        const searchCriteria = input.query.trim() ? { text: input.query.trim() } : { all: true };
        const matchedUids = await client.search(searchCriteria, { uid: true });
        if (!Array.isArray(matchedUids) || matchedUids.length === 0) {
          return [];
        }

        const recentUids = matchedUids.slice(-limit).reverse();
        const messages = await client.fetchAll(recentUids, {
          uid: true,
          envelope: true,
          flags: true,
        }, { uid: true });

        const summaries: MailSummary[] = [];
        for (const msg of messages) {
          const env = msg.envelope;
          summaries.push({
            id: String(msg.uid),
            account: "ionos",
            folder,
            messageId: env?.messageId || undefined,
            subject: env?.subject || "(Kein Betreff)",
            from: formatAddressList(env?.from),
            to: formatAddressList(env?.to),
            date: env?.date ? new Date(env.date).toISOString() : "",
            snippet: "",
            unread: !msg.flags?.has("\\Seen"),
            hasAttachments: false,
          });
        }

        // Keep newest first
        return summaries.reverse();
      } finally {
        lock.release();
      }
    } finally {
      await client.logout().catch(() => {});
    }
  }

  async getMessage(input: ReadMailInput): Promise<MailDetail> {
    const cfg = loadIonosConfig();
    if (!cfg) {
      throw new Error("IONOS Mail-Zugangsdaten (IONOS_MAIL_USER / IONOS_MAIL_PASSWORD) fehlen.");
    }

    const uid = Number(input.id);
    if (!Number.isInteger(uid) || uid <= 0) {
      throw new Error("Ungültige IMAP-UID.");
    }

    const folder = input.folder?.trim() || "INBOX";
    const client = createImapClient(cfg);

    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder);
      try {
        const fetched = await client.fetchOne(String(uid), {
          uid: true,
          flags: true,
          source: true,
        }, { uid: true });

        if (!fetched || !fetched.source) {
          throw new Error(`Nachricht ${uid} in '${folder}' nicht gefunden.`);
        }

        const parsed = await simpleParser(fetched.source);
        const attachments: MailAttachmentMeta[] = (parsed.attachments ?? []).map((att) => ({
          filename: att.filename || "attachment",
          contentType: att.contentType || "application/octet-stream",
          size: att.size ?? 0,
          inline: att.contentDisposition === "inline" || Boolean(att.cid),
          ...(att.cid ? { cid: att.cid } : {}),
        }));

        const refs = typeof parsed.references === "string" ? [parsed.references] : Array.isArray(parsed.references) ? parsed.references : undefined;

        const textBody = parsed.text ?? "";
        const rawHtmlBody = typeof parsed.html === "string" ? parsed.html : "";
        const htmlBody = resolveInlineCidImages(rawHtmlBody, parsed.attachments ?? []);

        return {
          id: String(uid),
          account: "ionos",
          folder,
          messageId: parsed.messageId || undefined,
          subject: parsed.subject || "(Kein Betreff)",
          from: parsed.from?.text || "",
          to: Array.isArray(parsed.to) ? parsed.to.map((a) => a.text).join(", ") : (parsed.to?.text || ""),
          cc: Array.isArray(parsed.cc) ? parsed.cc.map((a) => a.text).join(", ") : (parsed.cc?.text || undefined),
          date: parsed.date ? parsed.date.toISOString() : "",
          snippet: textBody.slice(0, 160).replace(/\s+/g, " ").trim(),
          unread: !fetched.flags?.has("\\Seen"),
          hasAttachments: attachments.some((a) => !a.inline),
          inReplyTo: parsed.inReplyTo || undefined,
          references: refs,
          textBody,
          htmlBody,
          attachments,
        };
      } finally {
        lock.release();
      }
    } finally {
      await client.logout().catch(() => {});
    }
  }

  async send(payload: PreparedMailPayload): Promise<SendMailResult> {
    const cfg = loadIonosConfig();
    if (!cfg) {
      throw new Error("IONOS Mail-Zugangsdaten (IONOS_MAIL_USER / IONOS_MAIL_PASSWORD) fehlen.");
    }

    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpPort === 465,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
    });

    const info = await transporter.sendMail({
      from: cfg.user,
      to: payload.to,
      ...(payload.cc.length > 0 ? { cc: payload.cc } : {}),
      ...(payload.bcc.length > 0 ? { bcc: payload.bcc } : {}),
      subject: payload.subject,
      text: payload.textBody,
      html: payload.htmlBody,
      ...(payload.inReplyTo ? { inReplyTo: payload.inReplyTo } : {}),
      ...(payload.references && payload.references.length > 0 ? { references: payload.references } : {}),
      attachments: payload.inlineImages.map((img) => ({
        filename: img.filename,
        content: Buffer.from(img.bytes),
        contentType: img.contentType,
        cid: img.cid,
        contentDisposition: "inline" as const,
      })),
    });

    return {
      account: "ionos",
      messageId: info.messageId || "",
    };
  }

  async performAction(input: Omit<MailActionInput, "action"> & { action: "delete" | "markRead" | "archive" }): Promise<void> {
    if (input.action === "archive") {
      throw new Error("Archivieren wird für IONOS IMAP nicht unterstützt.");
    }
    const cfg = loadIonosConfig();
    if (!cfg) {
      throw new Error("IONOS Mail-Zugangsdaten (IONOS_MAIL_USER / IONOS_MAIL_PASSWORD) fehlen.");
    }

    const folder = input.folder?.trim() || "INBOX";
    const client = createImapClient(cfg);
    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder);
      try {
        if (input.action === "delete") {
          await client.messageDelete(input.id, { uid: true });
        } else {
          await client.messageFlagsAdd(input.id, ["\\Seen"], { uid: true });
        }
      } finally {
        lock.release();
      }
    } finally {
      await client.logout().catch(() => {});
    }
  }

  async fetchAttachments(input: ReadMailInput): Promise<MailBinaryAttachment[]> {
    const cfg = loadIonosConfig();
    if (!cfg) {
      throw new Error("IONOS Mail-Zugangsdaten (IONOS_MAIL_USER / IONOS_MAIL_PASSWORD) fehlen.");
    }

    const folder = input.folder?.trim() || "INBOX";
    const client = createImapClient(cfg);
    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder);
      try {
        const msg = await client.fetchOne(input.id, { uid: true, source: true }, { uid: true });
        if (!msg || !msg.source) {
          throw new Error(`Nachricht '${input.id}' in '${folder}' nicht gefunden.`);
        }
        const parsed = await simpleParser(msg.source);
        return (parsed.attachments ?? []).map((att, idx) => ({
          filename: att.filename || `attachment-${idx + 1}`,
          contentType: att.contentType || "application/octet-stream",
          bytes: new Uint8Array(att.content),
        }));
      } finally {
        lock.release();
      }
    } finally {
      await client.logout().catch(() => {});
    }
  }
}
