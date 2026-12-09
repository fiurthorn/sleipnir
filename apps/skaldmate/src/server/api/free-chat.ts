/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import {
  type FreeChatImageRequest,
  type FreeChatMessage,
  type FreeChatRequest,
  generateFreeChatImage,
  getFreeChatModels,
  getFreeChatProviderStatus,
  type MessageContent,
  streamFreeChatCompletion,
} from "../services/free-chat-provider.ts";

export const freeChatRoutes = new Hono();

function isValidContent(content: unknown): content is MessageContent {
  if (typeof content === "string") {
    return content.trim().length > 0;
  }
  if (!Array.isArray(content) || content.length === 0) {
    return false;
  }
  return content.every((part) => {
    if (typeof part !== "object" || part === null || !("type" in part)) {
      return false;
    }
    const record = part as Record<string, unknown>;
    if (record.type === "text" && typeof record.text === "string") {
      return true;
    }
    if (
      record.type === "image_url" &&
      typeof record.image_url === "object" &&
      record.image_url !== null &&
      typeof (record.image_url as Record<string, unknown>).url === "string"
    ) {
      const url = ((record.image_url as Record<string, unknown>).url as string).trim();
      return /^https:\/\//i.test(url) || /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(url);
    }
    return false;
  });
}

freeChatRoutes.get("/free-chat/models", (c) => {
  return c.json({
    providers: getFreeChatProviderStatus(),
    models: getFreeChatModels(),
  });
});

freeChatRoutes.post("/free-chat/chat", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.text("Invalid JSON body", 400);
  }

  // Bouncer-Pattern
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return c.text("Request body must be an object", 400);
  }

  const raw = body as Record<string, unknown>;
  const model = typeof raw.model === "string" ? raw.model.trim() : "";
  const messages = Array.isArray(raw.messages) ? raw.messages : [];
  let temperature = 0.7;
  if (raw.temperature !== undefined) {
    if (
      typeof raw.temperature !== "number" ||
      !Number.isFinite(raw.temperature) ||
      raw.temperature < 0 ||
      raw.temperature > 2
    ) {
      return c.text("Invalid 'temperature' (must be finite number between 0 and 2)", 400);
    }
    temperature = raw.temperature;
  }

  if (!model) {
    return c.text("Missing 'model' field", 400);
  }

  if (messages.length === 0) {
    return c.text("Messages array cannot be empty", 400);
  }

  const validMessages: FreeChatMessage[] = [];
  for (const m of messages) {
    if (
      typeof m === "object" &&
      m !== null &&
      "role" in m &&
      "content" in m &&
      (m.role === "user" || m.role === "assistant" || m.role === "system") &&
      isValidContent(m.content)
    ) {
      validMessages.push({
        role: m.role,
        content: m.content as FreeChatMessage["content"],
      });
    }
  }

  if (validMessages.length === 0) {
    return c.text("No valid messages found in payload", 400);
  }

  const chatRequest: FreeChatRequest = {
    model,
    messages: validMessages,
    temperature,
  };

  // ZERO LOGGING: Prompts or stream data are never printed
  const stream = await streamFreeChatCompletion(chatRequest);

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});

freeChatRoutes.post("/free-chat/image", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  // Bouncer-Pattern
  if (typeof body !== "object" || body === null) {
    return c.json({ error: "Request body must be an object" }, 400);
  }

  const raw = body as Record<string, unknown>;
  const prompt = typeof raw.prompt === "string" ? raw.prompt.trim() : "";
  const model = typeof raw.model === "string" ? raw.model : undefined;
  const aspectRatio = raw.aspectRatio === "16:9" || raw.aspectRatio === "9:16" ? raw.aspectRatio : "1:1";

  if (!prompt) {
    return c.json({ error: "Missing or empty prompt" }, 400);
  }

  const req: FreeChatImageRequest = {
    prompt,
    model,
    aspectRatio,
  };

  // ZERO LOGGING: Prompt and image data are not logged
  try {
    const result = await generateFreeChatImage(req);
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Bildgenerierung fehlgeschlagen";
    return c.json({ error: message }, 502);
  }
});
