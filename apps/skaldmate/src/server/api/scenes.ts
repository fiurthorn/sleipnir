/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { z } from "zod";
import { initializeSceneSession } from "../services/director.ts";
import { expandMacros } from "../services/macros.ts";
import {
  deleteScene,
  getLocation,
  getPersona,
  getScene,
  listScenes,
  listSessions,
  saveScene,
  saveSession,
  slugifyName,
} from "../services/storage.ts";

const sceneBody = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  locationId: z.string().min(1),
  personaId: z.string().optional(),
  characterIds: z.array(z.string()).default([]),
  gameMasterId: z.string().min(1).default("chronist"),
  modelId: z.string().optional(),
  imageModelId: z.string().optional(),
  allowExtras: z.boolean().nullable().optional(),
  allowLocations: z.boolean().nullable().optional(),
  openingMessage: z.string().default(""),
  storyTime: z.string().default(""),
  sceneState: z.string().default(""),
  inventory: z.array(z.string()).optional().default([]),
  gmNotes: z.string().default(""),
});

export const sceneRoutes = new Hono();

sceneRoutes.get("/scenes", async (c) => c.json({ items: await listScenes() }));

sceneRoutes.post("/scenes", async (c) => {
  const parsed = sceneBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const item = await saveScene({
    ...parsed.data,
    allowExtras: parsed.data.allowExtras ?? undefined,
    allowLocations: parsed.data.allowLocations ?? undefined,
    id: parsed.data.id || slugifyName(parsed.data.title, "scene"),
  });
  return c.json({ item });
});

sceneRoutes.delete("/scenes/:id", async (c) => {
  const ok = await deleteScene(c.req.param("id"));
  return ok ? c.json({ ok: true }) : c.json({ error: "Szene nicht gefunden" }, 404);
});

sceneRoutes.post("/scenes/:id/start", async (c) => {
  const scene = await getScene(c.req.param("id"));
  if (!scene) return c.json({ error: "Szene nicht gefunden" }, 404);
  const [loc, persona, existingSessions] = await Promise.all([
    getLocation(scene.locationId),
    scene.personaId ? getPersona(scene.personaId) : Promise.resolve(null),
    listSessions(),
  ]);
  const variables: Record<string, string> = {};
  const baseTitle = expandMacros(scene.title.trim(), {
    userName: persona?.name,
    vars: variables,
  }) || scene.title.trim();
  const samePrefixCount = existingSessions.filter(
    (s) => s.title === baseTitle || s.title.startsWith(`${baseTitle} #`),
  ).length;
  const chatTitle = samePrefixCount === 0 ? baseTitle : `${baseTitle} #${samePrefixCount + 1}`;
  const now = new Date().toISOString();
  const created = await saveSession({
    id: crypto.randomUUID().slice(0, 12),
    title: chatTitle,
    locationId: scene.locationId,
    personaId: scene.personaId,
    characterIds: scene.characterIds,
    gameMasterId: scene.gameMasterId,
    modelId: scene.modelId,
    imageModelId: scene.imageModelId,
    allowExtras: scene.allowExtras,
    allowLocations: scene.allowLocations,
    storyTime: scene.storyTime || "",
    sceneState: scene.sceneState || loc?.defaultSceneState || "",
    inventory: Array.isArray(scene.inventory) ? [...scene.inventory] : [],
    variables,
    gmNotes: scene.gmNotes || "",
    resolvedContext: "",
    compressedSummary: "",
    compressedUntilIndex: 0,
    messages: [],
    createdAt: now,
    updatedAt: now,
  });
  const initialized = await initializeSceneSession(
    created,
    scene.openingMessage || undefined,
  );
  return c.json({ item: initialized }, 201);
});
