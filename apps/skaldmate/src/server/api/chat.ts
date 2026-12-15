/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { z } from "zod";
import { runStoryTurn } from "../services/director.ts";
import { buildSceneImagePrompt, generateAndSaveImage } from "../services/image.ts";
import { getLocation, getSession, listCharacters, saveSession } from "../services/storage.ts";
import { parseOptionalJsonBody } from "./shared.ts";

const editMessageBody = z.object({
  content: z.string().trim().min(1, "Nachricht darf nicht leer sein"),
});

const turnBody = z.object({
  message: z.string().optional(),
  forceCharacterId: z.string().optional(),
});

const sceneImageBody = z.object({
  customPrompt: z.string().optional(),
  imageModelId: z.string().optional(),
});

export const chatRoutes = new Hono();

chatRoutes.patch("/sessions/:id/messages/:messageId", async (c) => {
  const existing = await getSession(c.req.param("id"));
  if (!existing) return c.json({ error: "Szene nicht gefunden" }, 404);

  const parsed = editMessageBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  const messageId = c.req.param("messageId");
  const idx = existing.messages.findIndex((m) => m.id === messageId);
  if (idx === -1) return c.json({ error: "Nachricht nicht gefunden" }, 404);

  const nextMessages = existing.messages.map((m, i) => i === idx ? { ...m, content: parsed.data.content } : m);
  const updated = await saveSession({
    ...existing,
    messages: nextMessages,
  });
  return c.json({ item: updated });
});

chatRoutes.delete("/sessions/:id/messages/:messageId", async (c) => {
  const existing = await getSession(c.req.param("id"));
  if (!existing) return c.json({ error: "Szene nicht gefunden" }, 404);

  const messageId = c.req.param("messageId");
  const idx = existing.messages.findIndex((m) => m.id === messageId);
  if (idx === -1) return c.json({ error: "Nachricht nicht gefunden" }, 404);

  const fromHere = c.req.query("fromHere") === "1" || c.req.query("fromHere") === "true";
  const nextMessages = fromHere ? existing.messages.slice(0, idx) : existing.messages.filter((m) => m.id !== messageId);
  const updated = await saveSession({
    ...existing,
    messages: nextMessages,
    compressedUntilIndex: Math.min(existing.compressedUntilIndex, nextMessages.length),
  });
  return c.json({ item: updated });
});

chatRoutes.post("/sessions/:id/turn", async (c) => {
  const session = await getSession(c.req.param("id"));
  if (!session) return c.json({ error: "Szene nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = turnBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  try {
    const result = await runStoryTurn({
      session,
      userMessage: parsed.data.message,
      forceCharacterId: parsed.data.forceCharacterId,
    });
    return c.json(result);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Turn fehlgeschlagen" }, 500);
  }
});

chatRoutes.post("/sessions/:id/scene-image", async (c) => {
  const session = await getSession(c.req.param("id"));
  if (!session) return c.json({ error: "Szene nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = sceneImageBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  try {
    const [location, allChars] = await Promise.all([
      getLocation(session.locationId),
      listCharacters(),
    ]);
    const activeChars = allChars.filter((ch) => session.characterIds.includes(ch.id));
    const prompt = parsed.data.customPrompt?.trim() ||
      buildSceneImagePrompt(session, location, activeChars);
    const fileName = await generateAndSaveImage({
      prompt,
      modelId: parsed.data.imageModelId || session.imageModelId,
      filePrefix: `scenes/${session.id}/scene_${session.id}`,
      aspectRatio: "16:9",
    });

    const imgMsg = {
      id: crypto.randomUUID(),
      kind: "image" as const,
      speakerName: "Szenenbild",
      content: prompt,
      imageFile: fileName,
      imagePrompt: prompt,
      createdAt: new Date().toISOString(),
    };
    const updated = await saveSession({
      ...session,
      messages: [...session.messages, imgMsg],
    });
    return c.json({ session: updated, message: imgMsg });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Bildgenerierung fehlgeschlagen" }, 500);
  }
});
