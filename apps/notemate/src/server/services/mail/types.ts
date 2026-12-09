/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

export type MailAccountId = "ionos" | "gmail";

export interface MailAddress {
  name?: string;
  address: string;
}

export interface MailSummary {
  id: string;
  account: MailAccountId;
  folder: string;
  threadId?: string;
  messageId?: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  unread: boolean;
  hasAttachments: boolean;
}

export interface MailAttachmentMeta {
  filename: string;
  contentType: string;
  size: number;
  inline: boolean;
  cid?: string;
}

export interface MailDetail extends MailSummary {
  cc?: string;
  inReplyTo?: string;
  references?: string[];
  textBody: string;
  htmlBody: string;
  attachments: MailAttachmentMeta[];
}

export interface MermaidPngAttachment {
  /** Content-ID without angle brackets, e.g. "mermaid-1@notemate.mail" */
  cid: string;
  /** Base64-encoded PNG bytes (with or without data:image/png;base64, prefix) */
  base64Png: string;
  /** Optional alt text for the diagram */
  alt?: string;
}

export interface SearchMailInput {
  account: MailAccountId;
  query: string;
  folder?: string;
  limit?: number;
  accessToken?: string;
}

export interface ReadMailInput {
  account: MailAccountId;
  id: string;
  folder?: string;
  accessToken?: string;
}

export interface SendMailInput {
  account: MailAccountId;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  markdown: string;
  mermaidPngs?: MermaidPngAttachment[];
  inReplyTo?: string;
  references?: string[];
  threadId?: string;
  accessToken?: string;
}

export interface PreparedMailPayload {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  formattedMarkdown: string;
  textBody: string;
  htmlBody: string;
  inlineImages: Array<{
    cid: string;
    filename: string;
    contentType: "image/png";
    bytes: Uint8Array;
  }>;
  inReplyTo?: string;
  references?: string[];
  threadId?: string;
}

export interface SendMailResult {
  account: MailAccountId;
  messageId: string;
  threadId?: string;
}

export interface MailAccountStatus {
  account: MailAccountId;
  configured: boolean;
  label: string;
  details: string;
}

export type MailActionType = "delete" | "markRead" | "archive" | "scanmateQueue";

export interface MailActionInput {
  account: MailAccountId;
  id: string;
  action: MailActionType;
  folder?: string;
  accessToken?: string;
}

export interface MailActionResult {
  ok: boolean;
  account: MailAccountId;
  action: MailActionType;
  id: string;
  message: string;
  queuedCount?: number;
}

export interface MailBinaryAttachment {
  filename: string;
  contentType: string;
  bytes: Uint8Array;
}

export interface MailProviderPort {
  readonly account: MailAccountId;
  getStatus(accessToken?: string): MailAccountStatus;
  search(input: SearchMailInput): Promise<MailSummary[]>;
  getMessage(input: ReadMailInput): Promise<MailDetail>;
  send(payload: PreparedMailPayload, accessToken?: string): Promise<SendMailResult>;
  performAction?(input: Omit<MailActionInput, "action"> & { action: "delete" | "markRead" | "archive" }): Promise<void>;
  fetchAttachments?(input: ReadMailInput): Promise<MailBinaryAttachment[]>;
}
