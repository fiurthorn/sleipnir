/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { getAvailableModels } from "../services/config.ts";
import { DEFAULT_TONE_AND_WORLD_PROMPT } from "../services/director.ts";
import { readAssetBytes } from "../services/storage.ts";

export const configRoutes = new Hono();

configRoutes.get("/config", (c) => {
  return c.json({
    models: getAvailableModels(),
    defaultWorkshopPrompt: DEFAULT_TONE_AND_WORLD_PROMPT,
  });
});

configRoutes.get("/assets/*", async (c) => {
  const relPath = decodeURIComponent(c.req.path.replace(/^.*\/assets\//, ""));
  const asset = await readAssetBytes(relPath);
  if (!asset) return c.text("Not found", 404);
  return new Response(asset.bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": asset.contentType,
      "Cache-Control": "public, max-age=31536000",
    },
  });
});
