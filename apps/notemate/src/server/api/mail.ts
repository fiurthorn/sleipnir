/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { Sleipnir, SleipnirContext } from "@sleipnir/core";
import type { MailService } from "../services/mail/service.ts";
import { listMailAiModelGroups, type MailChatTurn, runMailComposeChat } from "../services/mail/ai.ts";
import type { MailAccountId, MermaidPngAttachment } from "../services/mail/types.ts";

function isAccountId(value: unknown): value is MailAccountId {
  return value === "ionos" || value === "gmail";
}

function parseAddressList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function parseMermaidPngs(value: unknown): MermaidPngAttachment[] {
  if (!Array.isArray(value)) return [];
  const items: MermaidPngAttachment[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const rec = entry as Record<string, unknown>;
    const cid = typeof rec.cid === "string" ? rec.cid.trim() : "";
    const base64Png = typeof rec.base64Png === "string" ? rec.base64Png.trim() : "";
    const alt = typeof rec.alt === "string" ? rec.alt.trim() : undefined;
    if (cid && base64Png) {
      items.push({ cid, base64Png, alt });
    }
  }
  return items;
}

function extractBearerToken(c: SleipnirContext, bodyToken?: unknown): string | undefined {
  if (typeof bodyToken === "string" && bodyToken.trim()) {
    return bodyToken.trim();
  }
  const header = c.req.header("Authorization") || "";
  if (/^Bearer\s+/i.test(header)) {
    return header.replace(/^Bearer\s+/i, "").trim() || undefined;
  }
  return undefined;
}

export function mailApi(app: Sleipnir, mailService: MailService, basePath?: string) {
  const prefix = basePath ? `${basePath}/api/mail` : "/api/mail";

  app.get(`${prefix}/status`, (c: SleipnirContext) => {
    const token = extractBearerToken(c);
    const googleClientId = Deno.env.get("GOOGLE_CLIENT_ID")?.trim() || "";
    return c.json({ accounts: mailService.getStatuses(token), googleClientId });
  });

  app.post(`${prefix}/preview`, async (c: SleipnirContext) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Ungültiger JSON-Body" }, 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return c.json({ error: "Body muss ein Objekt sein" }, 400);
    }

    const raw = body as Record<string, unknown>;
    const markdown = typeof raw.markdown === "string" ? raw.markdown : "";
    const subject = typeof raw.subject === "string" ? raw.subject : undefined;

    const preview = await mailService.preview(markdown, subject);
    return c.json(preview);
  });

  app.post(`${prefix}/search`, async (c: SleipnirContext) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Ungültiger JSON-Body" }, 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return c.json({ error: "Body muss ein Objekt sein" }, 400);
    }

    const raw = body as Record<string, unknown>;
    if (!isAccountId(raw.account)) {
      return c.json({ error: "Feld 'account' muss 'ionos' oder 'gmail' sein" }, 400);
    }

    const query = typeof raw.query === "string" ? raw.query : "";
    const folder = typeof raw.folder === "string" ? raw.folder : undefined;
    const limit = typeof raw.limit === "number" && Number.isFinite(raw.limit) ? raw.limit : undefined;
    const accessToken = extractBearerToken(c, raw.accessToken);

    try {
      const messages = await mailService.search({
        account: raw.account,
        query,
        folder,
        limit,
        accessToken,
      });
      return c.json({ messages });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Suche fehlgeschlagen" }, 502);
    }
  });

  app.post(`${prefix}/read`, async (c: SleipnirContext) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Ungültiger JSON-Body" }, 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return c.json({ error: "Body muss ein Objekt sein" }, 400);
    }

    const raw = body as Record<string, unknown>;
    if (!isAccountId(raw.account)) {
      return c.json({ error: "Feld 'account' muss 'ionos' oder 'gmail' sein" }, 400);
    }

    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    if (!id) {
      return c.json({ error: "Feld 'id' fehlt" }, 400);
    }

    const folder = typeof raw.folder === "string" ? raw.folder : undefined;
    const accessToken = extractBearerToken(c, raw.accessToken);

    try {
      const message = await mailService.getMessage({
        account: raw.account,
        id,
        folder,
        accessToken,
      });
      return c.json({ message });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Mail konnte nicht gelesen werden" }, 502);
    }
  });

  app.post(`${prefix}/send`, async (c: SleipnirContext) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Ungültiger JSON-Body" }, 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return c.json({ error: "Body muss ein Objekt sein" }, 400);
    }

    const raw = body as Record<string, unknown>;
    if (!isAccountId(raw.account)) {
      return c.json({ error: "Feld 'account' muss 'ionos' oder 'gmail' sein" }, 400);
    }

    const markdown = typeof raw.markdown === "string" ? raw.markdown : "";
    if (!markdown.trim()) {
      return c.json({ error: "Feld 'markdown' darf nicht leer sein" }, 400);
    }

    const accessToken = extractBearerToken(c, raw.accessToken);
    const mermaidPngs = parseMermaidPngs(raw.mermaidPngs);
    const replyToMessageId = typeof raw.replyToMessageId === "string" ? raw.replyToMessageId.trim() : "";

    try {
      if (replyToMessageId) {
        const result = await mailService.reply({
          account: raw.account,
          replyToMessageId,
          folder: typeof raw.folder === "string" ? raw.folder : undefined,
          markdown,
          to: parseAddressList(raw.to),
          cc: parseAddressList(raw.cc),
          subject: typeof raw.subject === "string" ? raw.subject : undefined,
          mermaidPngs,
          accessToken,
        });
        return c.json(result);
      }

      const to = parseAddressList(raw.to);
      if (to.length === 0) {
        return c.json({ error: "Mindestens ein Empfänger in 'to' erforderlich" }, 400);
      }
      const subject = typeof raw.subject === "string" ? raw.subject.trim() : "";
      if (!subject) {
        return c.json({ error: "Feld 'subject' fehlt" }, 400);
      }

      const result = await mailService.send({
        account: raw.account,
        to,
        cc: parseAddressList(raw.cc),
        bcc: parseAddressList(raw.bcc),
        subject,
        markdown,
        mermaidPngs,
        accessToken,
      });
      return c.json(result);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Versand fehlgeschlagen" }, 502);
    }
  });

  app.post(`${prefix}/action`, async (c: SleipnirContext) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Ungültiger JSON-Body" }, 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return c.json({ error: "Body muss ein Objekt sein" }, 400);
    }

    const raw = body as Record<string, unknown>;
    if (!isAccountId(raw.account)) {
      return c.json({ error: "Feld 'account' muss 'ionos' oder 'gmail' sein" }, 400);
    }
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    if (!id) {
      return c.json({ error: "Feld 'id' fehlt" }, 400);
    }
    const action = raw.action;
    if (action !== "delete" && action !== "markRead" && action !== "archive" && action !== "scanmateQueue") {
      return c.json({ error: "Feld 'action' muss 'delete', 'markRead', 'archive' oder 'scanmateQueue' sein" }, 400);
    }

    const folder = typeof raw.folder === "string" ? raw.folder.trim() : undefined;
    const accessToken = extractBearerToken(c, raw.accessToken);

    try {
      const result = await mailService.performAction({
        account: raw.account,
        id,
        action,
        folder,
        accessToken,
      });
      return c.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Mail-Aktion fehlgeschlagen";
      const status = msg.includes("401") ? 401 : 502;
      return c.json({ error: msg }, status);
    }
  });

  app.get(`${prefix}/ai-models`, (c: SleipnirContext) => {
    return c.json({ groups: listMailAiModelGroups() });
  });

  app.post(`${prefix}/ai-chat`, async (c: SleipnirContext) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Ungültiger JSON-Body" }, 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return c.json({ error: "Body muss ein Objekt sein" }, 400);
    }

    const raw = body as Record<string, unknown>;
    const rawMessages = Array.isArray(raw.messages) ? raw.messages : [];
    const messages: MailChatTurn[] = rawMessages
      .filter((m): m is Record<string, unknown> => typeof m === "object" && m !== null)
      .map((m) => ({
        role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
        content: typeof m.content === "string" ? m.content : "",
      }))
      .filter((m) => m.content.trim().length > 0);

    if (messages.length === 0) {
      return c.json({ error: "Mindestens eine Chat-Nachricht erforderlich" }, 400);
    }

    const draftRaw = typeof raw.draft === "object" && raw.draft !== null ? (raw.draft as Record<string, unknown>) : {};
    const account = draftRaw.account === "gmail" ? "gmail" : "ionos";

    try {
      const result = await runMailComposeChat({
        modelId: typeof raw.modelId === "string" ? raw.modelId : undefined,
        messages: messages.slice(-20),
        draft: {
          account,
          to: typeof draftRaw.to === "string" ? draftRaw.to : "",
          cc: typeof draftRaw.cc === "string" ? draftRaw.cc : "",
          subject: typeof draftRaw.subject === "string" ? draftRaw.subject : "",
          markdown: typeof draftRaw.markdown === "string" ? draftRaw.markdown : "",
        },
      });
      return c.json(result);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "KI-Chat fehlgeschlagen" }, 502);
    }
  });
}
