/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { z } from "zod";
import { buildPersonaPortraitPrompt, generateAndSaveImage } from "../services/image.ts";
import { deletePersona, getPersona, listPersonas, savePersona, slugifyName } from "../services/storage.ts";
import { ttsVoiceConfigSchema } from "../services/types.ts";
import { buildGalleryWithImage, handleDeleteEntity, imagePromptBody, parseOptionalJsonBody, registerGalleryRoutes } from "./shared.ts";

const personaBody = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  role: z.string().default(""),
  appearance: z.string().default(""),
  traits: z.string().default(""),
  background: z.string().default(""),
  voiceGender: z.enum(["", "female", "male"]).optional().default(""),
  ttsVoice: ttsVoiceConfigSchema.optional(),
  portraitFile: z.string().optional(),
  isDefault: z.boolean().optional().default(false),
});

export const personaRoutes = new Hono();

personaRoutes.get("/personas", async (c) => c.json({ items: await listPersonas() }));

personaRoutes.post("/personas", async (c) => {
  const parsed = personaBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const id = parsed.data.id || slugifyName(parsed.data.name, "persona");
  const existing = await getPersona(id);
  const item = await savePersona({
    ...parsed.data,
    id,
    gallery: existing?.gallery ?? [],
  });
  return c.json({ item });
});

personaRoutes.delete("/personas/:id", (c) => handleDeleteEntity(c, deletePersona));

registerGalleryRoutes(personaRoutes, "/personas", {
  notFoundMsg: "Persona nicht gefunden",
  filePrefix: "persona",
  defaultKind: "portrait",
  getEntity: getPersona,
  saveEntity: savePersona,
});

personaRoutes.post("/personas/:id/portrait", async (c) => {
  const persona = await getPersona(c.req.param("id"));
  if (!persona) return c.json({ error: "Persona nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = imagePromptBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const prompt = parsed.data.prompt?.trim() || buildPersonaPortraitPrompt(persona);

  try {
    const fileName = await generateAndSaveImage({
      prompt,
      modelId: parsed.data.imageModelId,
      filePrefix: `personas/${persona.id}/persona_${persona.id}`,
      aspectRatio: "1:1",
    });
    const gallery = buildGalleryWithImage(
      persona.gallery,
      persona.portraitFile,
      fileName,
      "portrait",
      prompt,
    );
    const updated = await savePersona({ ...persona, portraitFile: fileName, gallery });
    return c.json({ item: updated, fileName });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Bildfehler" }, 500);
  }
});

personaRoutes.delete("/personas/:id/portrait", async (c) => {
  const persona = await getPersona(c.req.param("id"));
  if (!persona) return c.json({ error: "Persona nicht gefunden" }, 404);
  const updated = await savePersona({ ...persona, portraitFile: undefined });
  return c.json({ item: updated });
});
