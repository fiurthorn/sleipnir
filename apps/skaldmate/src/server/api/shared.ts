/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { Context } from "hono";
import { z } from "zod";
import { EntityInUseError } from "../services/storage.ts";

export const imagePromptBody = z.object({
  prompt: z.string().optional(),
  imageModelId: z.string().optional(),
});

/**
 * Deletes an entity by route `:id` param and maps `EntityInUseError` to HTTP 409.
 */
export async function handleDeleteEntity(
  c: Context,
  deleter: (id: string) => Promise<boolean>,
) {
  try {
    const id = c.req.param("id") ?? "";
    const ok = await deleter(id);
    return ok ? c.json({ ok: true }) : c.json({ error: "Nicht gefunden" }, 404);
  } catch (err) {
    if (err instanceof EntityInUseError) {
      return c.json({ error: err.message, references: err.references }, 409);
    }
    throw err;
  }
}

/**
 * Parses an optional JSON request body, treating empty body as `{}`.
 */
export async function parseOptionalJsonBody(c: {
  req: { text: () => Promise<string> };
}): Promise<{ ok: true; data: unknown } | { ok: false }> {
  try {
    const text = await c.req.text();
    return { ok: true, data: text.trim() ? JSON.parse(text) : {} };
  } catch {
    return { ok: false };
  }
}
