/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { cleanupOrphanedSkaldAssets, runSkaldConsistencyCheck } from "../services/consistency.ts";
import { resolveSkaldId } from "../services/lookup.ts";
import { characterRoutes } from "./characters.ts";
import { chatRoutes } from "./chat.ts";
import { configRoutes } from "./config.ts";
import { freeChatRoutes } from "./free-chat.ts";
import { gameMasterRoutes } from "./gamemasters.ts";
import { locationRoutes } from "./locations.ts";
import { personaRoutes } from "./personas.ts";
import { sceneRoutes } from "./scenes.ts";
import { sessionRoutes } from "./sessions.ts";
import { ttsRoutes } from "./tts.ts";
import { workshopRoutes } from "./workshop.ts";

export const skaldApi = new Hono();

skaldApi.route("/", configRoutes);
skaldApi.route("/", personaRoutes);
skaldApi.route("/", characterRoutes);
skaldApi.route("/", locationRoutes);
skaldApi.route("/", gameMasterRoutes);
skaldApi.route("/", sceneRoutes);
skaldApi.route("/", sessionRoutes);
skaldApi.route("/", chatRoutes);
skaldApi.route("/", freeChatRoutes);
skaldApi.route("/", workshopRoutes);
skaldApi.route("/", ttsRoutes);

skaldApi.get("/lookup", async (c) => {
  const id = c.req.query("id")?.trim();
  if (!id) {
    return c.json({ error: "Query-Parameter 'id' fehlt" }, 400);
  }

  try {
    const result = await resolveSkaldId(id);
    return c.json(result);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "ID-Auflösung fehlgeschlagen" },
      500,
    );
  }
});

skaldApi.get("/consistency", async (c) => {
  const notifyEventmate = c.req.query("notify") === "1";
  try {
    const report = await runSkaldConsistencyCheck({ notifyEventmate });
    return c.json(report);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Konsistenzcheck fehlgeschlagen" },
      500,
    );
  }
});

skaldApi.post("/consistency/cleanup-assets", async (c) => {
  try {
    const result = await cleanupOrphanedSkaldAssets();
    return c.json({ ok: true, ...result });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Bereinigung fehlgeschlagen" },
      500,
    );
  }
});
