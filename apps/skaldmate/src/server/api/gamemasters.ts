/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { z } from "zod";
import { deleteGameMaster, listGameMasters, saveGameMaster, slugifyName } from "../services/storage.ts";
import { ttsVoiceConfigSchema } from "../services/types.ts";
import { handleDeleteEntity } from "./shared.ts";

const gmBody = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  style: z.string().default("neutral"),
  narrationFrequency: z.enum(["immer", "dann_und_wann", "nur_bei_aenderungen"]).default("dann_und_wann"),
  systemPrompt: z.string().default(""),
  voiceGender: z.enum(["", "female", "male"]).optional().default(""),
  ttsVoice: ttsVoiceConfigSchema.optional(),
  modelId: z.string().optional(),
  allowExtras: z.boolean().default(true),
  allowLocations: z.boolean().default(true),
});

export const gameMasterRoutes = new Hono();

gameMasterRoutes.get("/gamemasters", async (c) => c.json({ items: await listGameMasters() }));

gameMasterRoutes.post("/gamemasters", async (c) => {
  const parsed = gmBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const item = await saveGameMaster({
    ...parsed.data,
    id: parsed.data.id || slugifyName(parsed.data.name, "gm"),
  });
  return c.json({ item });
});

gameMasterRoutes.delete("/gamemasters/:id", (c) => handleDeleteEntity(c, deleteGameMaster));
