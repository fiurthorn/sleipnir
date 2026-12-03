/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { characterRoutes } from "./characters.ts";
import { chatRoutes } from "./chat.ts";
import { configRoutes } from "./config.ts";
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
skaldApi.route("/", workshopRoutes);
skaldApi.route("/", ttsRoutes);
