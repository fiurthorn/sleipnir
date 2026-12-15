/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals, assertStringIncludes } from "@std/assert";
import { buildRawMimeMessage, prepareOutgoingMail, renderMailPreview } from "./compose.ts";
import { resolveInlineCidImages } from "./cid.ts";
import { MailService } from "./service.ts";
import type { MailDetail, MailProviderPort, PreparedMailPayload } from "./types.ts";

const SAMPLE_PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

Deno.test("renderMailPreview - formats GFM and applies paper layout inline styles", async () => {
  const md = `# Hallo Welt

| Punkt | Status |
| --- | --- |
| API | OK |

\`\`\`mermaid
graph TD
  A --> B
\`\`\`
`;
  const preview = await renderMailPreview(md, "Testbetreff");
  assertStringIncludes(preview.htmlBody, "background-color: #e5e9f0");
  assertStringIncludes(preview.htmlBody, "background-color: #ffffff");
  assertStringIncludes(preview.htmlBody, "border-collapse: collapse");
  assertStringIncludes(preview.htmlBody, 'class="mermaid"');
});

Deno.test("prepareOutgoingMail - embeds Mermaid PNG via cid and creates plain-text fallback", async () => {
  const prepared = await prepareOutgoingMail({
    account: "ionos",
    to: ["empfaenger@example.com"],
    subject: "Architektur",
    markdown: "Siehe Ablauf:\n\n```mermaid\nsequenceDiagram\n  A->>B: Hi\n```\n",
    mermaidPngs: [
      {
        cid: "mermaid-1@notemate.mail",
        base64Png: `data:image/png;base64,${SAMPLE_PNG_B64}`,
        alt: "Ablaufdiagramm",
      },
    ],
  });

  assertStringIncludes(prepared.htmlBody, 'src="cid:mermaid-1@notemate.mail"');
  assertStringIncludes(prepared.htmlBody, 'alt="Ablaufdiagramm"');
  assertStringIncludes(prepared.textBody, "[Ablaufdiagramm – siehe angehängtes PNG]");
  assertEquals(prepared.inlineImages.length, 1);
  assertEquals(prepared.inlineImages[0].cid, "mermaid-1@notemate.mail");
  assertEquals(prepared.inlineImages[0].bytes.length > 0, true);
});

Deno.test("buildRawMimeMessage - builds multipart/alternative + multipart/related with reply headers", async () => {
  const prepared = await prepareOutgoingMail({
    account: "gmail",
    to: ["empfaenger@example.com"],
    subject: "Re: Rückfrage",
    markdown: "Antwort\n\n```mermaid\ngraph LR\n  X-->Y\n```",
    mermaidPngs: [{ cid: "m1@notemate.mail", base64Png: SAMPLE_PNG_B64 }],
    inReplyTo: "<orig-1@example.com>",
    references: ["<root@example.com>", "<orig-1@example.com>"],
  });

  const rawText = new TextDecoder().decode(buildRawMimeMessage(prepared, "ich@example.com"));
  assertStringIncludes(rawText, "multipart/alternative");
  assertStringIncludes(rawText, "multipart/related");
  assertStringIncludes(rawText, "Content-ID: <m1@notemate.mail>");
  assertStringIncludes(rawText, "In-Reply-To: <orig-1@example.com>");
  assertStringIncludes(rawText, "References: <root@example.com> <orig-1@example.com>");
});

Deno.test("MailService.reply - sets Re: subject, reply headers and threadId from original mail", async () => {
  const captured: PreparedMailPayload[] = [];

  const mockAdapter: MailProviderPort = {
    account: "gmail",
    getStatus: () => ({ account: "gmail", configured: true, label: "Mock", details: "ok" }),
    search: () => Promise.resolve([]),
    getMessage: () =>
      Promise.resolve(
        {
          id: "msg-42",
          account: "gmail",
          folder: "INBOX",
          threadId: "thr-99",
          messageId: "<msg-42@mail.example>",
          subject: "Angebot prüfen",
          from: "kunde@example.com",
          to: "ich@example.com",
          date: "2026-12-08T10:00:00Z",
          snippet: "Bitte prüfen",
          unread: false,
          hasAttachments: false,
          references: ["<msg-1@mail.example>"],
          textBody: "Bitte prüfen",
          htmlBody: "",
          attachments: [],
        } satisfies MailDetail,
      ),
    send: (payload) => {
      captured.push(payload);
      return Promise.resolve({ account: "gmail", messageId: "sent-1", threadId: payload.threadId });
    },
  };

  const service = new MailService({ gmail: mockAdapter });
  const result = await service.reply({
    account: "gmail",
    replyToMessageId: "msg-42",
    markdown: "Passt alles!",
  });

  const capturedPayload = captured[0];
  assertEquals(result.threadId, "thr-99");
  assertEquals(capturedPayload?.subject, "Re: Angebot prüfen");
  assertEquals(capturedPayload?.to, ["kunde@example.com"]);
  assertEquals(capturedPayload?.inReplyTo, "<msg-42@mail.example>");
  assertEquals(capturedPayload?.references, ["<msg-1@mail.example>", "<msg-42@mail.example>"]);
});

Deno.test("resolveInlineCidImages - replaces cid img sources with data URLs", () => {
  const pngBytes = new Uint8Array([137, 80, 78, 71]);
  const html = '<p>Hallo</p><img src="cid:logo-123@schule.de" alt="Logo"><img src=cid:logo-123@schule.de><img src="cid:missing@x">';
  const resolved = resolveInlineCidImages(html, [
    { cid: "<LOGO-123@schule.de>", contentType: "image/png; name=logo.png", content: pngBytes, size: pngBytes.byteLength },
  ]);

  assertStringIncludes(resolved, '<img src="data:image/png;base64,iVBORw==" alt="Logo">');
  assertStringIncludes(resolved, '<img src="data:image/png;base64,iVBORw==">');
  assertStringIncludes(resolved, 'src="cid:missing@x"');
});
