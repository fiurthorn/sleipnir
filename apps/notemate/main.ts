/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureSharedEnvLoaded } from "@sleipnir/core";
import app from "./src/server/router.tsx";

ensureSharedEnvLoaded();

const rawPort = Deno.env.get("PORT") ?? "3003";
const parsedPort = Number(rawPort);
const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 3003;

const basePath = Deno.env.get("BASE_PATH");
const developMode = Deno.env.get("APP_ENV") === "development";

Deno.serve({ port }, app(basePath, developMode).fetch);
