/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { z } from "zod";
import { buildCharacterPortraitPrompt, generateAndSaveImage } from "../services/image.ts";
import { deleteCharacter, getCharacter, listCharacters, saveCharacter, slugifyName } from "../services/storage.ts";
import { ttsVoiceConfigSchema } from "../services/types.ts";
import { buildGalleryWithImage, handleDeleteEntity, imagePromptBody, parseOptionalJsonBody, registerGalleryRoutes } from "./shared.ts";

const characterBody = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  role: z.string().default(""),
  clan: z.string().default(""),
  tags: z.array(z.string()).optional().default([]),
  inventory: z.array(z.string()).optional().default([]),
  appearance: z.string().default(""),
  personality: z.string().default(""),
  goals: z.string().default(""),
  speechStyle: z.string().default(""),
  greeting: z.string().default(""),
  exampleDialogue: z.string().default(""),
  relationships: z.string().default(""),
  portraitPrompt: z.string().default(""),
  voiceGender: z.enum(["", "female", "male"]).optional().default(""),
  ttsVoice: ttsVoiceConfigSchema.optional(),
  modelId: z.string().optional(),
  portraitFile: z.string().optional(),
});

export const characterRoutes = new Hono();

characterRoutes.get("/characters", async (c) => c.json({ items: await listCharacters() }));

characterRoutes.post("/characters", async (c) => {
  const parsed = characterBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const id = parsed.data.id || slugifyName(parsed.data.name, "char");
  const existing = await getCharacter(id);
  const item = await saveCharacter({
    ...parsed.data,
    id,
    gallery: existing?.gallery ?? [],
  });
  return c.json({ item });
});

characterRoutes.delete("/characters/:id", (c) => handleDeleteEntity(c, deleteCharacter));

registerGalleryRoutes(characterRoutes, "/characters", {
  notFoundMsg: "Charakter nicht gefunden",
  filePrefix: "portrait",
  defaultKind: "portrait",
  getEntity: getCharacter,
  saveEntity: saveCharacter,
});

characterRoutes.post("/characters/:id/portrait", async (c) => {
  const char = await getCharacter(c.req.param("id"));
  if (!char) return c.json({ error: "Charakter nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = imagePromptBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const prompt = parsed.data.prompt?.trim() ||
    char.portraitPrompt?.trim() ||
    buildCharacterPortraitPrompt(char);

  try {
    const fileName = await generateAndSaveImage({
      prompt,
      modelId: parsed.data.imageModelId,
      filePrefix: `characters/${char.id}/portrait_${char.id}`,
      aspectRatio: "1:1",
    });
    const gallery = buildGalleryWithImage(
      char.gallery,
      char.portraitFile,
      fileName,
      "portrait",
      prompt,
    );
    const updated = await saveCharacter({
      ...char,
      portraitFile: fileName,
      portraitPrompt: prompt,
      gallery,
    });
    return c.json({ item: updated, fileName });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Bildfehler" }, 500);
  }
});

characterRoutes.delete("/characters/:id/portrait", async (c) => {
  const char = await getCharacter(c.req.param("id"));
  if (!char) return c.json({ error: "Charakter nicht gefunden" }, 404);
  const updated = await saveCharacter({ ...char, portraitFile: undefined });
  return c.json({ item: updated });
});
