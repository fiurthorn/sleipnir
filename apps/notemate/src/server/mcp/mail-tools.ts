/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MCP_ANNOTATIONS, mcpError, mcpJson, type McpServer, z } from "@sleipnir/core/mcp";
import type { MailService } from "../services/mail/service.ts";

/** Registriert alle MCP-Tools für Status, Suche, Lesen, Senden und Aktionen im Mail-Client. */
export function registerMailTools(server: McpServer, mail: MailService): void {
  server.tool(
    "notemate_mail_status",
    "Prüft den Konfigurationsstatus der Mail-Konten (ionos und gmail).",
    {
      accessToken: z.string().optional().describe("Optionales Google OAuth2 Access-Token für Gmail"),
    },
    MCP_ANNOTATIONS.readOnly,
    ({ accessToken }) => {
      return mcpJson({ accounts: mail.getStatuses(accessToken) });
    },
  );

  server.tool(
    "notemate_mail_search",
    "Sucht E-Mails in einem Postfach ('ionos' via IMAP oder 'gmail' via REST API).",
    {
      account: z.enum(["ionos", "gmail"]).describe("Ziel-Postfach: 'ionos' oder 'gmail'"),
      query: z.string().describe("Suchbegriff (z. B. Absender, Betreff oder Gmail-Query; leer = neueste Mails)"),
      folder: z.string().optional().describe("IMAP-Ordner (nur für 'ionos', Standard: 'INBOX')"),
      limit: z.number().int().min(1).max(50).optional().describe("Maximale Anzahl Treffer (Standard: 15)"),
      accessToken: z.string().optional().describe("Optionales Google OAuth2 Access-Token für Gmail"),
    },
    MCP_ANNOTATIONS.readOnly,
    async ({ account, query, folder, limit, accessToken }) => {
      try {
        const messages = await mail.search({ account, query, folder, limit, accessToken });
        return mcpJson({ messages });
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Mail-Suche fehlgeschlagen");
      }
    },
  );

  server.tool(
    "notemate_mail_read",
    "Liest den vollständigen Inhalt (inkl. Text, HTML und Metadaten für Antworten) einer einzelnen E-Mail.",
    {
      account: z.enum(["ionos", "gmail"]).describe("Ziel-Postfach: 'ionos' oder 'gmail'"),
      id: z.string().min(1).describe("Nachrichten-ID (IMAP-UID bei 'ionos', Message-ID bei 'gmail')"),
      folder: z.string().optional().describe("IMAP-Ordner (nur für 'ionos', Standard: 'INBOX')"),
      accessToken: z.string().optional().describe("Optionales Google OAuth2 Access-Token für Gmail"),
    },
    MCP_ANNOTATIONS.readOnly,
    async ({ account, id, folder, accessToken }) => {
      try {
        const message = await mail.getMessage({ account, id, folder, accessToken });
        return mcpJson({ message });
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Mail konnte nicht gelesen werden");
      }
    },
  );

  server.tool(
    "notemate_mail_send",
    "Sendet eine neue E-Mail oder beantwortet eine bestehende Mail (formatiert Markdown, rendert Papier-HTML inkl. GFM).",
    {
      account: z.enum(["ionos", "gmail"]).describe("Ziel-Postfach: 'ionos' oder 'gmail'"),
      to: z.array(z.string().min(1)).optional().describe("Empfänger-Adressen (bei Antwort optional)"),
      cc: z.array(z.string().min(1)).optional().describe("CC-Adressen"),
      subject: z.string().optional().describe("Betreff (bei neuer Mail Pflicht, bei Antwort optional)"),
      markdown: z.string().min(1).describe("E-Mail-Inhalt als GitHub-Flavored Markdown"),
      replyToMessageId: z.string().optional().describe("Falls gesetzt: ID der Mail, auf die geantwortet wird"),
      folder: z.string().optional().describe("IMAP-Ordner der Original-Mail (nur für 'ionos')"),
      accessToken: z.string().optional().describe("Optionales Google OAuth2 Access-Token für Gmail"),
    },
    MCP_ANNOTATIONS.write,
    async ({ account, to, cc, subject, markdown, replyToMessageId, folder, accessToken }) => {
      try {
        if (replyToMessageId) {
          const result = await mail.reply({
            account,
            replyToMessageId,
            folder,
            markdown,
            to,
            cc,
            subject,
            accessToken,
          });
          return mcpJson(result);
        }

        if (!to || to.length === 0) {
          return mcpError("Für eine neue E-Mail muss mindestens ein Empfänger in 'to' angegeben werden.");
        }
        if (!subject || !subject.trim()) {
          return mcpError("Für eine neue E-Mail muss ein Betreff ('subject') angegeben werden.");
        }

        const result = await mail.send({
          account,
          to,
          cc,
          subject: subject.trim(),
          markdown,
          accessToken,
        });
        return mcpJson(result);
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Mail-Versand fehlgeschlagen");
      }
    },
  );

  server.tool(
    "notemate_mail_action",
    "Führt eine Aktion auf einer E-Mail aus ('delete', 'markRead', 'archive' für Gmail, 'scanmateQueue' für Anhänge).",
    {
      account: z.enum(["ionos", "gmail"]).describe("Ziel-Postfach: 'ionos' oder 'gmail'"),
      id: z.string().min(1).describe("Nachrichten-ID (IMAP-UID bei 'ionos', Message-ID bei 'gmail')"),
      action: z.enum(["delete", "markRead", "archive", "scanmateQueue"]).describe("Aktion auf der E-Mail"),
      folder: z.string().optional().describe("Optionaler IMAP-Ordner bei 'ionos' (Standard: INBOX)"),
      accessToken: z.string().optional().describe("Optionales Google OAuth2 Access-Token für Gmail"),
    },
    MCP_ANNOTATIONS.write,
    async ({ account, id, action, folder, accessToken }) => {
      try {
        const result = await mail.performAction({ account, id, action, folder, accessToken });
        return mcpJson(result);
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Mail-Aktion fehlgeschlagen");
      }
    },
  );
}
