/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { generateText, Output, stepCountIs } from "ai";
import { stringify as stringifyYaml } from "@std/yaml";
import { type Context, Hono } from "hono";
import { z } from "zod";
import { createSkaldmateWorkshopTools, SKALD_MUTATING_TOOL_NAMES } from "../mcp.ts";
import { getAvailableModels } from "../services/config.ts";
import {
  buildSessionPromptPreview,
  DEFAULT_TONE_AND_WORLD_PROMPT,
  initializeSceneSession,
  resolveTextModel,
  runStoryTurn,
} from "../services/director.ts";
import { expandMacros } from "../services/macros.ts";
import {
  computeTtsCacheHash,
  readSessionAudioExportFile,
  readSessionAudioExportMeta,
  readTtsDiskCache,
  saveSessionAudioExport,
  writeTtsDiskCache,
} from "../services/tts-cache.ts";
import {
  buildCharacterPortraitPrompt,
  buildLocationImagePrompt,
  buildLocationMapPrompt,
  buildPersonaPortraitPrompt,
  buildSceneImagePrompt,
  generateAndSaveImage,
} from "../services/image.ts";
import {
  deleteCharacter,
  deleteGameMaster,
  deleteLocation,
  deletePersona,
  deleteScene,
  deleteSession,
  EntityInUseError,
  getCharacter,
  getGameMaster,
  getLocation,
  getPersona,
  getScene,
  getSession,
  listCharacters,
  listGameMasters,
  listLocations,
  listPersonas,
  listScenes,
  listSessions,
  readAssetBytes,
  saveCharacter,
  saveGameMaster,
  saveLocation,
  savePersona,
  saveScene,
  saveSession,
  slugifyName,
} from "../services/storage.ts";

export const skaldApi = new Hono();

skaldApi.get("/config", (c) => {
  return c.json({
    models: getAvailableModels(),
    defaultWorkshopPrompt: DEFAULT_TONE_AND_WORLD_PROMPT,
  });
});

// Personas
const personaBody = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  role: z.string().default(""),
  appearance: z.string().default(""),
  traits: z.string().default(""),
  background: z.string().default(""),
  voiceGender: z.enum(["", "female", "male"]).optional().default(""),
  portraitFile: z.string().optional(),
  isDefault: z.boolean().optional().default(false),
});

skaldApi.get("/personas", async (c) => c.json({ items: await listPersonas() }));
skaldApi.post("/personas", async (c) => {
  const parsed = personaBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const item = await savePersona({
    ...parsed.data,
    id: parsed.data.id || slugifyName(parsed.data.name, "persona"),
  });
  return c.json({ item });
});
async function handleDeleteEntity(c: Context, deleter: (id: string) => Promise<boolean>) {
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

skaldApi.delete("/personas/:id", (c) => handleDeleteEntity(c, deletePersona));

const imagePromptBody = z.object({
  prompt: z.string().optional(),
  imageModelId: z.string().optional(),
});

async function parseOptionalJsonBody(c: { req: { text: () => Promise<string> } }): Promise<
  { ok: true; data: unknown } | { ok: false }
> {
  try {
    const text = await c.req.text();
    return { ok: true, data: text.trim() ? JSON.parse(text) : {} };
  } catch {
    return { ok: false };
  }
}

skaldApi.post("/personas/:id/portrait", async (c) => {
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
      filePrefix: `persona_${persona.id}`,
      aspectRatio: "1:1",
    });
    const updated = await savePersona({ ...persona, portraitFile: fileName });
    return c.json({ item: updated, fileName });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Bildfehler" }, 500);
  }
});

skaldApi.delete("/personas/:id/portrait", async (c) => {
  const persona = await getPersona(c.req.param("id"));
  if (!persona) return c.json({ error: "Persona nicht gefunden" }, 404);
  const updated = await savePersona({ ...persona, portraitFile: undefined });
  return c.json({ item: updated });
});

// Characters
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
  modelId: z.string().optional(),
  portraitFile: z.string().optional(),
});

skaldApi.get("/characters", async (c) => c.json({ items: await listCharacters() }));
skaldApi.post("/characters", async (c) => {
  const parsed = characterBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const item = await saveCharacter({
    ...parsed.data,
    id: parsed.data.id || slugifyName(parsed.data.name, "char"),
  });
  return c.json({ item });
});
skaldApi.delete("/characters/:id", (c) => handleDeleteEntity(c, deleteCharacter));

skaldApi.post("/characters/:id/portrait", async (c) => {
  const char = await getCharacter(c.req.param("id"));
  if (!char) return c.json({ error: "Charakter nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = imagePromptBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const prompt = parsed.data.prompt?.trim() || char.portraitPrompt?.trim() || buildCharacterPortraitPrompt(char);

  try {
    const fileName = await generateAndSaveImage({
      prompt,
      modelId: parsed.data.imageModelId,
      filePrefix: `portrait_${char.id}`,
      aspectRatio: "1:1",
    });
    const updated = await saveCharacter({
      ...char,
      portraitFile: fileName,
      portraitPrompt: prompt,
    });
    return c.json({ item: updated, fileName });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Bildfehler" }, 500);
  }
});

skaldApi.delete("/characters/:id/portrait", async (c) => {
  const char = await getCharacter(c.req.param("id"));
  if (!char) return c.json({ error: "Charakter nicht gefunden" }, 404);
  const updated = await saveCharacter({ ...char, portraitFile: undefined });
  return c.json({ item: updated });
});

// Locations
const locationBody = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  parentId: z.string().optional(),
  residentIds: z.array(z.string()).default([]),
  connectedLocationIds: z.array(z.string()).default([]),
  description: z.string().default(""),
  atmosphere: z.string().default(""),
  details: z.string().default(""),
  openingMessage: z.string().default(""),
  defaultSceneState: z.string().default(""),
  imagePrompt: z.string().default(""),
  imageFile: z.string().optional(),
  mapPrompt: z.string().default(""),
  mapFile: z.string().optional(),
});

skaldApi.get("/locations", async (c) => c.json({ items: await listLocations() }));
skaldApi.post("/locations", async (c) => {
  const parsed = locationBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const item = await saveLocation({
    ...parsed.data,
    id: parsed.data.id || slugifyName(parsed.data.name, "loc"),
  });
  return c.json({ item });
});
skaldApi.delete("/locations/:id", (c) => handleDeleteEntity(c, deleteLocation));

skaldApi.post("/locations/:id/image", async (c) => {
  const loc = await getLocation(c.req.param("id"));
  if (!loc) return c.json({ error: "Ort nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = imagePromptBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const prompt = parsed.data.prompt?.trim() || loc.imagePrompt?.trim() || buildLocationImagePrompt(loc);

  try {
    const fileName = await generateAndSaveImage({
      prompt,
      modelId: parsed.data.imageModelId,
      filePrefix: `loc_${loc.id}`,
      aspectRatio: "16:9",
    });
    const updated = await saveLocation({
      ...loc,
      imageFile: fileName,
      imagePrompt: prompt,
    });
    return c.json({ item: updated, fileName });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Bildfehler" }, 500);
  }
});

skaldApi.post("/locations/:id/map", async (c) => {
  const loc = await getLocation(c.req.param("id"));
  if (!loc) return c.json({ error: "Ort nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = imagePromptBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const allLocations = await listLocations();
  const childLocations = allLocations.filter((item) => item.parentId === loc.id);
  const prompt = parsed.data.prompt?.trim() || loc.mapPrompt?.trim() || buildLocationMapPrompt(loc, childLocations);

  try {
    const fileName = await generateAndSaveImage({
      prompt,
      modelId: parsed.data.imageModelId,
      filePrefix: `locmap_${loc.id}`,
      aspectRatio: "16:9",
    });
    const updated = await saveLocation({
      ...loc,
      mapFile: fileName,
      mapPrompt: parsed.data.prompt?.trim() || loc.mapPrompt || "",
    });
    return c.json({ item: updated, fileName });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Kartenfehler" }, 500);
  }
});

const elaborateLocationBody = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  description: z.string().default(""),
  atmosphere: z.string().default(""),
  details: z.string().default(""),
  mapPrompt: z.string().default(""),
  modelId: z.string().optional(),
});

skaldApi.post("/locations/elaborate-map", async (c) => {
  const parsed = elaborateLocationBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  const input = parsed.data;
  const allLocations = await listLocations();
  const childLocations = input.id ? allLocations.filter((item) => item.parentId === input.id) : [];
  const childSummary = childLocations.length > 0
    ? childLocations.map((ch) => `- ${ch.name}${ch.description ? `: ${ch.description}` : ""}`).join("\n")
    : "Keine expliziten Unter-Orte angelegt.";

  try {
    const model = resolveTextModel(input.modelId);
    const elaborateSchema = z.object({
      description: z.string().min(1).describe("Lebendige, räumlich klare Ortsbeschreibung auf Deutsch (3-5 Sätze)"),
      mapPrompt: z
        .string()
        .min(1)
        .describe("Präziser englischer Bild-Prompt für eine Top-Down-Landkarte oder einen Grundriss dieses Ortes"),
    });
    const elaborateSystem =
      "Du bist ein präziser Weltenbauer und Kartograph für ein deutschsprachiges Rollenspiel. Erstelle aus den Ortsdaten sowohl eine atmosphärische, räumlich nachvollziehbare Ortsbeschreibung (Deutsch) als auch einen klaren, bildlichen Top-Down-Karten-/Grundriss-Prompt (Englisch, ohne Textlabels-Spam, ohne Personen).";
    const elaboratePrompt = [
      `Ortsname: ${input.name}`,
      input.description ? `Bisherige Beschreibung: ${input.description}` : "",
      input.atmosphere ? `Atmosphäre: ${input.atmosphere}` : "",
      input.details ? `Details/Requisiten: ${input.details}` : "",
      input.mapPrompt ? `Bisherige Karten-Notizen: ${input.mapPrompt}` : "",
      `Untergeordnete Orte:\n${childSummary}`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const { output } = await generateText({
        model,
        output: Output.object({ schema: elaborateSchema }),
        system: elaborateSystem,
        prompt: elaboratePrompt,
      });
      return c.json(output);
    } catch {
      const fallback = await generateText({
        model,
        system: `${elaborateSystem}\n\nAntworte ausschließlich als valides JSON-Objekt: {"description": "...", "mapPrompt": "..."}.`,
        prompt: elaboratePrompt,
      });
      const jsonMatch = fallback.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("Modell konnte keine Ortsbeschreibung erzeugen.");
      }
      const parsedFallback = elaborateSchema.parse(JSON.parse(jsonMatch[0]));
      return c.json(parsedFallback);
    }
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "KI-Ausarbeitung fehlgeschlagen" }, 500);
  }
});

// Game Masters
const gmBody = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  style: z.string().default("neutral"),
  narrationFrequency: z.enum(["immer", "dann_und_wann", "nur_bei_aenderungen"]).default("dann_und_wann"),
  systemPrompt: z.string().default(""),
  voiceGender: z.enum(["", "female", "male"]).optional().default(""),
  modelId: z.string().optional(),
  allowExtras: z.boolean().default(true),
});

skaldApi.get("/gamemasters", async (c) => c.json({ items: await listGameMasters() }));
skaldApi.post("/gamemasters", async (c) => {
  const parsed = gmBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const item = await saveGameMaster({
    ...parsed.data,
    id: parsed.data.id || slugifyName(parsed.data.name, "gm"),
  });
  return c.json({ item });
});
skaldApi.delete("/gamemasters/:id", (c) => handleDeleteEntity(c, deleteGameMaster));

// Scene Templates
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
  openingMessage: z.string().default(""),
  sceneState: z.string().default(""),
  inventory: z.array(z.string()).optional().default([]),
  gmNotes: z.string().default(""),
});

skaldApi.get("/scenes", async (c) => c.json({ items: await listScenes() }));
skaldApi.post("/scenes", async (c) => {
  const parsed = sceneBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const item = await saveScene({
    ...parsed.data,
    allowExtras: parsed.data.allowExtras ?? undefined,
    id: parsed.data.id || slugifyName(parsed.data.title, "scene"),
  });
  return c.json({ item });
});
skaldApi.delete("/scenes/:id", async (c) => {
  const ok = await deleteScene(c.req.param("id"));
  return ok ? c.json({ ok: true }) : c.json({ error: "Szene nicht gefunden" }, 404);
});
skaldApi.post("/scenes/:id/start", async (c) => {
  const scene = await getScene(c.req.param("id"));
  if (!scene) return c.json({ error: "Szene nicht gefunden" }, 404);
  const [loc, persona, existingSessions] = await Promise.all([
    getLocation(scene.locationId),
    scene.personaId ? getPersona(scene.personaId) : Promise.resolve(null),
    listSessions(),
  ]);
  const variables: Record<string, string> = {};
  const baseTitle = expandMacros(scene.title.trim(), { userName: persona?.name, vars: variables }) || scene.title.trim();
  const samePrefixCount = existingSessions.filter((s) => s.title === baseTitle || s.title.startsWith(`${baseTitle} #`)).length;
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
  const initialized = await initializeSceneSession(created, scene.openingMessage || undefined);
  return c.json({ item: initialized }, 201);
});

// Sessions
const createSessionBody = z.object({
  title: z.string().min(1),
  locationId: z.string().min(1),
  personaId: z.string().optional(),
  characterIds: z.array(z.string()).default([]),
  gameMasterId: z.string().min(1).default("chronist"),
  modelId: z.string().optional(),
  imageModelId: z.string().optional(),
  allowExtras: z.boolean().nullable().optional(),
  sceneState: z.string().default(""),
  inventory: z.array(z.string()).default([]),
  gmNotes: z.string().default(""),
  openingMessage: z.string().optional(),
});

skaldApi.get("/sessions", async (c) => c.json({ items: await listSessions() }));
skaldApi.get("/sessions/:id", async (c) => {
  const item = await getSession(c.req.param("id"));
  return item ? c.json({ item }) : c.json({ error: "Szene nicht gefunden" }, 404);
});
skaldApi.get("/sessions/:id/prompt-preview", async (c) => {
  const session = await getSession(c.req.param("id"));
  if (!session) return c.json({ error: "Szene nicht gefunden" }, 404);
  const preview = await buildSessionPromptPreview(session);
  return c.json({ preview });
});

skaldApi.post("/sessions", async (c) => {
  const parsed = createSessionBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const [loc, persona] = await Promise.all([
    getLocation(parsed.data.locationId),
    parsed.data.personaId ? getPersona(parsed.data.personaId) : Promise.resolve(null),
  ]);
  const now = new Date().toISOString();
  const { openingMessage, ...sessionData } = parsed.data;
  const variables: Record<string, string> = {};
  const expandedTitle = expandMacros(sessionData.title.trim(), { userName: persona?.name, vars: variables }) || sessionData.title.trim();
  const created = await saveSession({
    ...sessionData,
    allowExtras: sessionData.allowExtras ?? undefined,
    title: expandedTitle,
    sceneState: sessionData.sceneState || loc?.defaultSceneState || "",
    variables,
    id: crypto.randomUUID().slice(0, 12),
    messages: [],
    createdAt: now,
    updatedAt: now,
  });
  const initialized = await initializeSceneSession(created, openingMessage);
  return c.json({ item: initialized }, 201);
});

const cloneSessionBody = z.object({
  title: z.string().min(1).optional(),
  includeHistory: z.boolean().optional().default(true),
});

skaldApi.post("/sessions/:id/clone", async (c) => {
  const existing = await getSession(c.req.param("id"));
  if (!existing) return c.json({ error: "Szene nicht gefunden" }, 404);
  const raw = await c.req.json().catch(() => ({}));
  const parsed = cloneSessionBody.safeParse(raw);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  const now = new Date().toISOString();
  const newTitle = parsed.data.title?.trim() || `${existing.title} (Kopie)`;

  if (parsed.data.includeHistory) {
    const cloned = await saveSession({
      ...existing,
      id: crypto.randomUUID().slice(0, 12),
      title: newTitle,
      createdAt: now,
      updatedAt: now,
    });
    return c.json({ item: cloned }, 201);
  }

  const loc = await getLocation(existing.locationId);
  const freshBase = await saveSession({
    ...existing,
    id: crypto.randomUUID().slice(0, 12),
    title: newTitle,
    sceneState: loc?.defaultSceneState || existing.sceneState,
    gmNotes: "",
    resolvedContext: "",
    compressedSummary: "",
    compressedUntilIndex: 0,
    messages: [],
    createdAt: now,
    updatedAt: now,
  });
  const initialized = await initializeSceneSession(freshBase);
  return c.json({ item: initialized }, 201);
});

async function buildSessionMarkdown(sessionId: string): Promise<{ title: string; markdown: string } | null> {
  const session = await getSession(sessionId);
  if (!session) return null;

  const [location, persona, gm, allCharacters] = await Promise.all([
    getLocation(session.locationId),
    session.personaId ? getPersona(session.personaId) : Promise.resolve(null),
    getGameMaster(session.gameMasterId),
    listCharacters(),
  ]);

  const charById = new Map(allCharacters.map((c) => [c.id, c]));
  const presentCharacters = session.characterIds
    .map((id) => charById.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  // Voice map keyed by speakerName so NoteMate TTS can assign female/male voices per speaker
  const voices: Record<string, string> = {};
  if (gm) voices[gm.name] = gm.voiceGender || "";
  if (persona) voices[persona.name] = persona.voiceGender || "";
  for (const ch of presentCharacters) {
    voices[ch.name] = ch.voiceGender || "";
  }
  for (const msg of session.messages) {
    if (msg.kind === "image" || voices[msg.speakerName] !== undefined) continue;
    if (msg.speakerId && charById.has(msg.speakerId)) {
      voices[msg.speakerName] = charById.get(msg.speakerId)?.voiceGender || "";
    }
  }

  const frontmatterObj: Record<string, unknown> = {
    title: session.title,
    tags: ["skaldmate", "geschichte"],
    created: session.createdAt,
    updated: session.updatedAt,
    scene: {
      sessionId: session.id,
      modelId: session.modelId || null,
      imageModelId: session.imageModelId || null,
      sceneState: session.sceneState || "",
      variables: session.variables || {},
    },
    location: {
      id: session.locationId,
      name: location?.name || session.locationId,
    },
    gamemaster: {
      id: session.gameMasterId,
      name: gm?.name || session.gameMasterId,
      style: gm?.style || "",
      narrationFrequency: gm?.narrationFrequency || "dann_und_wann",
      voiceGender: gm?.voiceGender || "",
    },
    ...(persona
      ? {
        persona: {
          id: persona.id,
          name: persona.name,
          voiceGender: persona.voiceGender || "",
        },
      }
      : {}),
    characters: presentCharacters.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      voiceGender: c.voiceGender || "",
      modelId: c.modelId || null,
    })),
    voices,
  };

  const yamlHeader = stringifyYaml(frontmatterObj, { lineWidth: 120 }).trim();

  const lines: string[] = [
    "---",
    yamlHeader,
    "---",
    "",
    `# ${session.title}`,
    "",
    `- **Ort:** ${location?.name || session.locationId}`,
    `- **Spielleiter:** ${gm?.name || session.gameMasterId}`,
    persona ? `- **Persona:** ${persona.name}` : "",
    presentCharacters.length > 0 ? `- **Charaktere:** ${presentCharacters.map((c) => c.name).join(", ")}` : "",
    session.sceneState ? `- **Zustand:** ${session.sceneState}` : "",
    "",
  ].filter((line, idx, arr) => !(line === "" && arr[idx - 1] === "") && line !== undefined);

  if (session.compressedSummary?.trim()) {
    lines.push("## Bisherige Handlung", "", session.compressedSummary.trim(), "");
  }

  lines.push("## Geschichte", "");
  for (const msg of session.messages) {
    if (msg.kind === "narrator") {
      lines.push(`> *${msg.speakerName}:* ${msg.content}`, "");
    } else if (msg.kind === "image") {
      lines.push(`*(Szenenbild: ${msg.imagePrompt || msg.imageFile || "Bild"})*`, "");
    } else {
      lines.push(`**${msg.speakerName}:** ${msg.content}`, "");
    }
  }

  return { title: session.title, markdown: lines.join("\n").trim() + "\n" };
}

async function postNoteToNotemate(path: string, content: string): Promise<{ ok: boolean; path: string; note?: unknown }> {
  const configured = Deno.env.get("NOTEMATE_URL")?.trim();
  const candidates = configured ? [configured.replace(/\/$/, "")] : ["http://notemate:3003", "http://localhost:3003"];

  let lastError = "NoteMate nicht erreichbar";
  for (const baseUrl of candidates) {
    try {
      const res = await fetch(`${baseUrl}/api/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, content }),
      });
      const data = await res.json().catch(() => ({})) as Record<string, unknown>;
      if (!res.ok) {
        lastError = typeof data.error === "string" ? data.error : `HTTP ${res.status}`;
        continue;
      }
      return { ok: true, path, note: data.note };
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Netzwerkfehler";
    }
  }
  throw new Error(lastError);
}

skaldApi.get("/sessions/:id/markdown", async (c) => {
  const doc = await buildSessionMarkdown(c.req.param("id"));
  if (!doc) return c.json({ error: "Szene nicht gefunden" }, 404);
  return c.json(doc);
});

const exportNotemateBody = z.object({
  path: z.string().trim().min(1).refine(
    (val) => !val.startsWith("/") && !val.includes("..") && !val.includes("\0"),
    "Ungültiger Zielpfad",
  ).optional(),
});

skaldApi.post("/sessions/:id/export-notemate", async (c) => {
  const doc = await buildSessionMarkdown(c.req.param("id"));
  if (!doc) return c.json({ error: "Szene nicht gefunden" }, 404);

  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = exportNotemateBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  const defaultSlug = slugifyName(doc.title, "geschichte");
  let targetPath = parsed.data.path?.trim() || `Geschichten/${defaultSlug}.md`;
  if (!targetPath.toLowerCase().endsWith(".md")) {
    targetPath = `${targetPath}.md`;
  }

  try {
    const result = await postNoteToNotemate(targetPath, doc.markdown);
    return c.json(result);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "NoteMate-Export fehlgeschlagen" }, 502);
  }
});

const patchSessionBody = z.object({
  title: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  personaId: z.string().optional(),
  characterIds: z.array(z.string()).optional(),
  inventory: z.array(z.string()).optional(),
  gmNotes: z.string().optional(),
  gameMasterId: z.string().trim().min(1).optional(),
  modelId: z.string().optional(),
  imageModelId: z.string().optional(),
  allowExtras: z.boolean().nullable().optional(),
  sceneState: z.string().optional(),
  compressedSummary: z.string().optional(),
});

skaldApi.patch("/sessions/:id", async (c) => {
  const existing = await getSession(c.req.param("id"));
  if (!existing) return c.json({ error: "Szene nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = patchSessionBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  const body = parsed.data;
  const nextLocationId = body.locationId ?? existing.locationId;
  const nextPersonaId = body.personaId !== undefined ? body.personaId || undefined : existing.personaId;
  const nextCharacterIds = body.characterIds ?? existing.characterIds;
  const nextInventory = body.inventory ? body.inventory.map((item) => item.trim()).filter(Boolean) : existing.inventory;
  const nextSceneState = body.sceneState ?? existing.sceneState;
  const nextGmNotes = body.gmNotes ?? existing.gmNotes;
  const contextChanged = nextLocationId !== existing.locationId ||
    nextPersonaId !== existing.personaId ||
    nextSceneState !== existing.sceneState ||
    JSON.stringify(nextCharacterIds) !== JSON.stringify(existing.characterIds) ||
    JSON.stringify(nextInventory) !== JSON.stringify(existing.inventory);

  const updated = await saveSession({
    ...existing,
    title: body.title ?? existing.title,
    locationId: nextLocationId,
    personaId: nextPersonaId,
    characterIds: nextCharacterIds,
    inventory: nextInventory,
    gmNotes: nextGmNotes,
    gameMasterId: body.gameMasterId ?? existing.gameMasterId,
    modelId: body.modelId !== undefined ? body.modelId || undefined : existing.modelId,
    imageModelId: body.imageModelId !== undefined ? body.imageModelId || undefined : existing.imageModelId,
    allowExtras: body.allowExtras === undefined ? existing.allowExtras : (body.allowExtras ?? undefined),
    sceneState: nextSceneState,
    resolvedContext: contextChanged ? "" : existing.resolvedContext,
    compressedSummary: body.compressedSummary ?? existing.compressedSummary,
  });
  return c.json({ item: updated });
});

skaldApi.delete("/sessions/:id", async (c) => {
  const ok = await deleteSession(c.req.param("id"));
  return ok ? c.json({ ok: true }) : c.json({ error: "Nicht gefunden" }, 404);
});

const editMessageBody = z.object({
  content: z.string().trim().min(1, "Nachricht darf nicht leer sein"),
});

skaldApi.patch("/sessions/:id/messages/:messageId", async (c) => {
  const existing = await getSession(c.req.param("id"));
  if (!existing) return c.json({ error: "Szene nicht gefunden" }, 404);

  const parsed = editMessageBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  const messageId = c.req.param("messageId");
  const idx = existing.messages.findIndex((m) => m.id === messageId);
  if (idx === -1) return c.json({ error: "Nachricht nicht gefunden" }, 404);

  const nextMessages = existing.messages.map((m, i) => (i === idx ? { ...m, content: parsed.data.content } : m));
  const updated = await saveSession({
    ...existing,
    messages: nextMessages,
  });
  return c.json({ item: updated });
});

skaldApi.delete("/sessions/:id/messages/:messageId", async (c) => {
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

const turnBody = z.object({
  message: z.string().optional(),
  forceCharacterId: z.string().optional(),
});

skaldApi.post("/sessions/:id/turn", async (c) => {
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

const sceneImageBody = z.object({
  customPrompt: z.string().optional(),
  imageModelId: z.string().optional(),
});

skaldApi.post("/sessions/:id/scene-image", async (c) => {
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
    const prompt = parsed.data.customPrompt?.trim() || buildSceneImagePrompt(session, location, activeChars);
    const fileName = await generateAndSaveImage({
      prompt,
      modelId: parsed.data.imageModelId || session.imageModelId,
      filePrefix: `scene_${session.id}`,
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

// Neutral Workshop Chat (right-side drawer with context-aware MCP tools)
const workshopImageSchema = z
  .string()
  .max(15_000_000, "Bild ist zu groß")
  .refine(
    (val) => /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(val),
    "Ungültiges Bildformat (erwartet base64 Data-URL)",
  );

const workshopBody = z.object({
  modelId: z.string().optional(),
  customSystemPrompt: z.string().max(4000).optional(),
  context: z.object({
    activeSessionId: z.string().optional(),
    activeSessionTitle: z.string().optional(),
    activeLocationId: z.string().optional(),
    sidebarTab: z.string().optional(),
    viewMode: z.string().optional(),
  }).optional(),
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string(),
      image: workshopImageSchema.optional(),
    }).refine(
      (m) => m.content.trim().length > 0 || Boolean(m.image),
      "Nachricht darf nicht leer sein",
    ),
  ).min(1),
});

skaldApi.post("/workshop", async (c) => {
  const parsed = workshopBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  try {
    const model = resolveTextModel(parsed.data.modelId);
    let latestUploadedImage: string | undefined;
    for (let i = parsed.data.messages.length - 1; i >= 0; i--) {
      if (parsed.data.messages[i].role === "user" && parsed.data.messages[i].image) {
        latestUploadedImage = parsed.data.messages[i].image;
        break;
      }
    }
    const tools = createSkaldmateWorkshopTools({ latestUploadedImage });
    const ctx = parsed.data.context;
    const contextHint = [
      ctx?.viewMode ? `Aktuelle Ansicht: ${ctx.viewMode}` : "",
      ctx?.sidebarTab ? `Aktiver Sidebar-Tab: ${ctx.sidebarTab}` : "",
      ctx?.activeSessionId
        ? `Geöffneter Chat: "${ctx.activeSessionTitle ?? ctx.activeSessionId}" (ID: ${ctx.activeSessionId}, Ort-ID: ${
          ctx.activeLocationId ?? "unbekannt"
        })`
        : "Kein aktiver Chat geöffnet.",
    ].filter(Boolean).join(" | ");

    const toneGuidance = parsed.data.customSystemPrompt !== undefined ? parsed.data.customSystemPrompt.trim() : DEFAULT_TONE_AND_WORLD_PROMPT;

    const systemPrompt = [
      "Du bist der kontextsensitive Werkstatt-Assistent (Agent-Engine) in Skaldmate.",
      toneGuidance,
      "Du hast direkten Zugriff auf die Skaldmate-MCP-Tools (skaldmate_list_*, skaldmate_get_*, skaldmate_save_*, skaldmate_update_session, skaldmate_delete_*), um bestehende Charaktere, Spielleiter, Personas, Orte, Szenen-Vorlagen und aktive Sessions/Chats auszulesen und auf Wunsch direkt neu anzulegen oder zu aktualisieren. (Für laufende Chats nutze skaldmate_update_session, für Szenen-Vorlagen skaldmate_save_scene.)",
      "WICHTIG (Tool-Nutzung): Wenn du Informationen nachschlagen oder etwas anlegen/ändern/löschen sollst, MUSST du zwingend die bereitgestellten Tools als echten Funktionsaufruf (tool_calls) ausführen – beschreibe Aktionen niemals nur als Text oder JSON-Block. Behaupte NIEMALS, du hättest etwas gespeichert, geändert oder gelöscht, wenn du nicht tatsächlich das passende skaldmate_save_*, skaldmate_update_session oder skaldmate_delete_*-Tool in diesem Zug aufgerufen hast.",
      [
        "SKALDMATE-ARCHITEKTUR (Was gehört wohin?):",
        "- Orte (skaldmate_save_location): Hierarchie per `parentId` (z. B. Root-Universum Terra/Eternia -> Stadt/Haus -> Raum). Übergeordnete `description` kurz halten (1-2 Sätze), Details in den konkreten Raum. `residentIds` = fest dort anwesende Orts-NPCs. `connectedLocationIds` = Portale zwischen Welten/fernen Orten (Reise erzeugt automatisch einen einmaligen Rückreisestein im Inventar).",
        "- Charaktere (skaldmate_save_character): `clan` = informative Clan-/Fraktionszugehörigkeit für Prompts; `tags` = Filter-Tags für die Sidebar; `greeting` = nur bei Szenenstart.",
        "- Spielleiter (skaldmate_save_gamemaster): Regiestil, `narrationFrequency`, `allowExtras` (Standard für spontane Nebenfiguren). WICHTIG: `gameMasterId` in Szenen/Sessions darf NUR eine echte ID aus `skaldmate_list_gamemasters` sein (niemals eine Charakter-ID!).",
        "- Szenen-Vorlage (skaldmate_save_scene) vs. laufender Chat (skaldmate_update_session): Vorlagen sind wiederverwendbare Start-Setups (`allowExtras`: true/false/null=wie SL). Laufende Chats (Besetzung `characterIds`, `locationId`, `gameMasterId`, `sceneState`, `gmNotes`, `inventory`) änderst du mit `skaldmate_update_session`.",
      ].join("\n"),
      `Aktueller UI-Kontext: ${contextHint}`,
      "Wenn der Nutzer ein Bild im Werkstatt-Chat hochgeladen hat, kannst du es sehen und auf Wunsch mit `skaldmate_assign_uploaded_image` direkt einem Charakter (`character`), einer Persona (`persona`) oder einem Ort (`location`) als Portrait/Bild zuordnen.",
      "Wenn der Nutzer sich auf den aktuellen Chat, vorhandene Figuren/Orte/Szenen bezieht, lies diese zuerst per Tool nach statt zu raten. Für Teil-Updates (z. B. nur Tags ändern) genügt `id` plus die geänderten Felder; bei größeren Aufträgen kannst du mehrere `skaldmate_save_*`-Calls parallel bündeln. Wenn du etwas anlegst oder änderst, bestätige kurz die erzeugte ID und wichtigsten Felder. Unterstützte Makros in Skaldmate: {{random:...}}, {{roll:2d20}}, {{rand:1-10}}, {{time}}, {{var:=wert}}, {{$var}}, {{random_character: Name=..., Rolle/Hinweis}} / {{random_characters: 2-3, Hinweis}} (session-lokale Figuren), {{random_location: Name=..., Beschreibung}} / {{random_locations: 2, Hinweis}} (session-lokale zukünftige Orte) sowie {{sl: ...}} / {{gm: ...}} (geheime Regie-Blöcke nur für den Spielleiter, im Chat ausgeblendet). Antworte präzise auf Deutsch.",
    ].join("\n\n");

    const aiMessages = parsed.data.messages.map((m) => {
      if (m.role === "user" && m.image) {
        return {
          role: "user" as const,
          content: [
            { type: "text" as const, text: m.content || "Bitte analysiere dieses Bild." },
            { type: "image" as const, image: m.image },
          ],
        };
      }
      return {
        role: m.role,
        content: m.content,
      };
    });

    let result;
    let toolsFallbackNote = "";
    try {
      result = await generateText({
        model,
        system: systemPrompt,
        messages: aiMessages,
        tools,
        stopWhen: stepCountIs(30),
      });
    } catch (toolErr) {
      const msg = toolErr instanceof Error ? toolErr.message : String(toolErr);
      const isBadRequest = /bad request|tool|function/i.test(msg);
      if (!isBadRequest) {
        throw toolErr;
      }
      console.warn("[Skaldmate Workshop] Modell unterstützt keine Tools, Fallback ohne Tools:", msg);
      result = await generateText({
        model,
        system: systemPrompt,
        messages: aiMessages,
      });
      toolsFallbackNote = "\n\n_(Hinweis: Das gewählte Modell unterstützt keine Werkstatt-Tools, daher reine Text-Antwort.)_";
    }

    const collectTools = (resObj: typeof result) => {
      const resSteps = resObj.steps ?? [];
      const used = Array.from(
        new Set(resSteps.flatMap((step) => (step.toolCalls ?? []).map((call) => call.toolName))),
      );
      const errs = resSteps.flatMap((step) =>
        (step.toolResults ?? [])
          .map((tr) => {
            const out = (tr as { output?: unknown }).output;
            if (out && typeof out === "object" && "error" in out) {
              return `${tr.toolName}: ${String((out as { error: unknown }).error)}`;
            }
            return "";
          })
          .filter(Boolean)
      );
      return { resSteps, used, errs };
    };

    const SAVE_HALLUCINATION_RE =
      /(?:habe|wurde|wurden|ist|sind)\s+(?:ich\s+)?(?:jetzt\s+|nun\s+|soeben\s+)?(?:entsprechend\s+|alle[sn]?\s+)?(?:gespeichert|aktualisiert|geändert|angepasst|angelegt|erstellt|eingetragen|gelöscht)/i;

    let { resSteps: steps, used: toolsUsed, errs: toolErrors } = collectTools(result);
    let mutated = toolsUsed.some((name) => SKALD_MUTATING_TOOL_NAMES.has(name));
    let replyText = result.text.trim() || (toolsUsed.length > 0 ? "Werkstatt-Aktion ausgeführt." : "Keine Antwort erhalten.");

    // Auto-retry once if the model claimed to have saved/updated without calling any mutating tool
    if (!toolsFallbackNote && !mutated && SAVE_HALLUCINATION_RE.test(replyText)) {
      console.warn("[Skaldmate Workshop] Modell behauptete Save ohne mutierendes Tool -> Auto-Retry...");
      try {
        const retryResult = await generateText({
          model,
          system: systemPrompt,
          messages: [
            ...parsed.data.messages,
            { role: "assistant", content: replyText },
            {
              role: "user",
              content:
                "SYSTEM-KORREKTUR: Du hast im Text behauptet, etwas gespeichert/angelegt/aktualisiert zu haben, aber KEIN schreibendes Tool (skaldmate_save_*, skaldmate_update_session, skaldmate_delete_*) aufgerufen! Führe alle angekündigten Änderungen JETZT zwingend per echtem Tool-Call aus.",
            },
          ],
          tools,
          stopWhen: stepCountIs(30),
        });
        const retryStats = collectTools(retryResult);
        steps = [...steps, ...retryStats.resSteps];
        toolsUsed = Array.from(new Set([...toolsUsed, ...retryStats.used]));
        toolErrors = [...toolErrors, ...retryStats.errs];
        mutated = toolsUsed.some((name) => SKALD_MUTATING_TOOL_NAMES.has(name));
        if (retryResult.text.trim()) {
          replyText = retryResult.text.trim();
        } else if (mutated) {
          replyText = "Werkstatt-Änderungen per Tool gespeichert.";
        }
      } catch (retryErr) {
        console.warn("[Skaldmate Workshop] Auto-Retry fehlgeschlagen:", retryErr);
      }
    }

    console.info(
      `[Skaldmate Workshop] model=${parsed.data.modelId || "default"} steps=${steps.length} finish=${result.finishReason} tools=${
        toolsUsed.join(",") || "none"
      }${toolErrors.length ? ` errors=${toolErrors.join(" | ")}` : ""}`,
    );
    const hallucinatedSave = !mutated && SAVE_HALLUCINATION_RE.test(replyText);
    const hallucinationNote = hallucinatedSave
      ? "\n\n_(⚠️ Hinweis: In diesem Zug wurde kein speicherndes Werkstatt-Tool aufgerufen — nichts wurde gespeichert. Tipp: Werkstatt einmal „Leeren“, falls noch alte Text-Antworten im Verlauf stehen.)_"
      : "";
    const toolErrorNote = toolErrors.length > 0 ? `\n\n_(⚠️ Tool-Fehler: ${toolErrors.slice(0, 3).join("; ")})_` : "";

    return c.json({
      reply: `${replyText}${toolsFallbackNote}${hallucinationNote}${toolErrorNote}`,
      toolsUsed,
      mutated,
    });
  } catch (err) {
    console.error("[Skaldmate Workshop Error]", err);
    return c.json({ error: err instanceof Error ? err.message : "Werkstatt-Fehler" }, 500);
  }
});

// Local Supertonic TTS Proxy (no external reverse proxy needed)
const DEFAULT_SUPERTONIC_VOICES = [
  { id: "F1", name: "F1 (Weiblich 1)", gender: "female" },
  { id: "F2", name: "F2 (Weiblich 2)", gender: "female" },
  { id: "F3", name: "F3 (Weiblich 3)", gender: "female" },
  { id: "F4", name: "F4 (Weiblich 4)", gender: "female" },
  { id: "F5", name: "F5 (Weiblich 5)", gender: "female" },
  { id: "M1", name: "M1 (Männlich 1)", gender: "male" },
  { id: "M2", name: "M2 (Männlich 2)", gender: "male" },
  { id: "M3", name: "M3 (Männlich 3)", gender: "male" },
  { id: "M4", name: "M4 (Männlich 4)", gender: "male" },
  { id: "M5", name: "M5 (Männlich 5)", gender: "male" },
];

let cachedSupertonicUrl = "";

async function resolveSupertonicBaseUrl(forceProbe = false): Promise<{ url: string; available: boolean }> {
  const explicit = Deno.env.get("SUPERTONIC_URL")?.trim();
  if (explicit) {
    const clean = explicit.replace(/\/+$/, "");
    if (!forceProbe) return { url: clean, available: true };
    try {
      const res = await fetch(`${clean}/health`, { signal: AbortSignal.timeout(1500) });
      return { url: clean, available: res.ok };
    } catch {
      return { url: clean, available: false };
    }
  }

  const candidates = [
    cachedSupertonicUrl,
    "http://127.0.0.1:8088",
    "http://host.containers.internal:8088",
    "http://host.docker.internal:8088",
    "http://supertonic:8088",
  ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

  for (const url of candidates) {
    try {
      const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1200) });
      if (res.ok) {
        cachedSupertonicUrl = url;
        return { url, available: true };
      }
    } catch {
      // try next candidate
    }
  }

  return { url: cachedSupertonicUrl || "http://127.0.0.1:8088", available: false };
}

skaldApi.get("/tts/status", async (c) => {
  const { available, url } = await resolveSupertonicBaseUrl(true);
  return c.json({ available, url, voices: DEFAULT_SUPERTONIC_VOICES });
});

const ttsSpeakBodySchema = z.object({
  text: z.string().trim().min(1).max(4000),
  voice: z.string().trim().min(1).max(64).default("F1"),
  speed: z.number().min(0.5).max(2.0).default(1.0),
});

const MAX_TTS_CACHE_ENTRIES = 30;
const ttsAudioCache = new Map<string, { bytes: Uint8Array; contentType: string }>();
const ttsInflight = new Map<string, Promise<{ bytes: Uint8Array; contentType: string }>>();

function setTtsCacheEntry(key: string, value: { bytes: Uint8Array; contentType: string }): void {
  if (ttsAudioCache.has(key)) ttsAudioCache.delete(key);
  ttsAudioCache.set(key, value);
  if (ttsAudioCache.size > MAX_TTS_CACHE_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) ttsAudioCache.delete(oldestKey);
  }
}

async function synthesizeWithSupertonic(
  baseUrl: string,
  text: string,
  voice: string,
  speed: number,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  let res = await fetch(`${baseUrl}/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      lang: "de",
      voice,
      normalize: true,
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (res.status === 404) {
    res = await fetch(`${baseUrl}/v1/audio/speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "supertonic",
        input: text,
        voice,
        response_format: "wav",
        speed,
      }),
      signal: AbortSignal.timeout(30000),
    });
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Supertonic-Fehler (${res.status}): ${errText.slice(0, 200)}`);
  }

  const resType = (res.headers.get("Content-Type") || "").toLowerCase();
  if (resType.includes("application/json")) {
    const meta = await res.json().catch(() => null) as { output_file?: string } | null;
    const rawFile = meta?.output_file ? String(meta.output_file).replace(/^\/+/, "") : "";
    if (!rawFile || rawFile.includes("..") || rawFile.includes("/")) {
      throw new Error("Supertonic lieferte keine gültige Audio-Datei zurück.");
    }
    const audioRes = await fetch(`${baseUrl}/${encodeURIComponent(rawFile)}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!audioRes.ok) {
      throw new Error(`Audio-Download fehlgeschlagen (${audioRes.status})`);
    }
    return {
      bytes: new Uint8Array(await audioRes.arrayBuffer()),
      contentType: audioRes.headers.get("Content-Type") || "audio/wav",
    };
  }

  return {
    bytes: new Uint8Array(await res.arrayBuffer()),
    contentType: res.headers.get("Content-Type") || "audio/wav",
  };
}

async function getOrSynthesizeTts(
  baseUrl: string,
  text: string,
  voice: string,
  speed: number,
): Promise<{ bytes: Uint8Array; contentType: string; cacheHit: boolean }> {
  const cacheKey = `${voice}|${text}`;
  const cached = ttsAudioCache.get(cacheKey);
  if (cached) {
    setTtsCacheEntry(cacheKey, cached);
    return { ...cached, cacheHit: true };
  }

  const diskHash = await computeTtsCacheHash(voice, text);
  const diskBytes = await readTtsDiskCache(diskHash);
  if (diskBytes) {
    const entry = { bytes: diskBytes, contentType: "audio/wav" };
    setTtsCacheEntry(cacheKey, entry);
    return { ...entry, cacheHit: true };
  }

  let inflight = ttsInflight.get(cacheKey);
  if (!inflight) {
    inflight = synthesizeWithSupertonic(baseUrl, text, voice, speed)
      .then(async (result) => {
        setTtsCacheEntry(cacheKey, result);
        await writeTtsDiskCache(diskHash, result.bytes).catch(() => {});
        return result;
      })
      .finally(() => {
        ttsInflight.delete(cacheKey);
      });
    ttsInflight.set(cacheKey, inflight);
  }
  const audio = await inflight;
  return { ...audio, cacheHit: false };
}

function splitTtsTextChunks(text: string, maxLen = 220): string[] {
  const clean = text.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const sentences = clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [clean];
  const chunks: string[] = [];
  let current = "";
  for (const rawSentence of sentences) {
    const s = rawSentence.trim();
    if (!s || !/[\p{L}\p{N}]/u.test(s)) continue;
    if (current && current.length + 1 + s.length > maxLen) {
      chunks.push(current);
      current = s;
    } else {
      current = current ? `${current} ${s}` : s;
    }
  }
  if (current && /[\p{L}\p{N}]/u.test(current)) chunks.push(current);
  return chunks;
}

function extractWavPcmData(wavBytes: Uint8Array): {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcm: Uint8Array;
} | null {
  if (wavBytes.length < 44) return null;
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  if (view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) {
    return null;
  }
  let sampleRate = 44100;
  let numChannels = 1;
  let bitsPerSample = 16;
  let offset = 12;
  while (offset + 8 <= wavBytes.length) {
    const chunkId = view.getUint32(offset, false);
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;
    if (chunkId === 0x666d7420 && bodyStart + 16 <= wavBytes.length) {
      numChannels = view.getUint16(bodyStart + 2, true);
      sampleRate = view.getUint32(bodyStart + 4, true);
      bitsPerSample = view.getUint16(bodyStart + 14, true);
    } else if (chunkId === 0x64617461) {
      const end = Math.min(wavBytes.length, bodyStart + chunkSize);
      return {
        sampleRate,
        numChannels,
        bitsPerSample,
        pcm: wavBytes.subarray(bodyStart, end),
      };
    }
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }
  return null;
}

function buildStitchedWav(
  segments: { pcm: Uint8Array; pauseAfterMs: number }[],
  sampleRate: number,
  numChannels: number,
  bitsPerSample: number,
): Uint8Array {
  const bytesPerSample = Math.max(1, bitsPerSample / 8);
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;

  let dataLength = 0;
  const silenceSizes = segments.map((seg) => {
    const samples = Math.round((sampleRate * seg.pauseAfterMs) / 1000);
    return samples * blockAlign;
  });
  for (let i = 0; i < segments.length; i++) {
    dataLength += segments[i].pcm.length + silenceSizes[i];
  }

  const out = new Uint8Array(44 + dataLength);
  const view = new DataView(out.buffer);
  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) out[off + i] = str.charCodeAt(i);
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataLength, true);

  let pos = 44;
  for (let i = 0; i < segments.length; i++) {
    out.set(segments[i].pcm, pos);
    pos += segments[i].pcm.length + silenceSizes[i];
  }
  return out;
}

async function convertWavToMp3(wavBytes: Uint8Array): Promise<Uint8Array | null> {
  const tmpWav = await Deno.makeTempFile({ prefix: "skald-tts-", suffix: ".wav" }).catch(() => "");
  const tmpMp3 = await Deno.makeTempFile({ prefix: "skald-tts-", suffix: ".mp3" }).catch(() => "");
  if (!tmpWav || !tmpMp3) {
    if (tmpWav) await Deno.remove(tmpWav).catch(() => {});
    if (tmpMp3) await Deno.remove(tmpMp3).catch(() => {});
    return null;
  }
  try {
    await Deno.writeFile(tmpWav, wavBytes);
    const cmd = new Deno.Command("ffmpeg", {
      args: ["-y", "-i", tmpWav, "-c:a", "libmp3lame", "-q:a", "3", tmpMp3],
      stdout: "null",
      stderr: "piped",
    });
    const output = await cmd.output();
    if (!output.success) return null;
    const mp3Bytes = await Deno.readFile(tmpMp3);
    return mp3Bytes.length > 0 ? mp3Bytes : null;
  } catch {
    return null;
  } finally {
    await Deno.remove(tmpWav).catch(() => {});
    await Deno.remove(tmpMp3).catch(() => {});
  }
}

interface AudioExportJob {
  id: string;
  sessionId: string;
  status: "running" | "done" | "error";
  phase: "synthesizing" | "encoding" | "done" | "error";
  doneChunks: number;
  totalChunks: number;
  fileName: string;
  contentType: string;
  bytes?: Uint8Array;
  error?: string;
  createdAt: number;
}

const audioExportJobs = new Map<string, AudioExportJob>();

function pruneExpiredAudioExportJobs(): void {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, job] of audioExportJobs.entries()) {
    if (job.createdAt < cutoff) audioExportJobs.delete(id);
  }
}

skaldApi.post("/sessions/:id/export-audio", async (c) => {
  pruneExpiredAudioExportJobs();
  const session = await getSession(c.req.param("id"));
  if (!session) return c.json({ error: "Session nicht gefunden" }, 404);

  const { url: baseUrl, available } = await resolveSupertonicBaseUrl(true);
  if (!available) {
    return c.json({ error: "Supertonic TTS ist lokal nicht erreichbar (Port 8088)." }, 502);
  }

  const [allChars, allGms] = await Promise.all([listCharacters(), listGameMasters()]);
  const charById = new Map<string, { voiceGender?: string }>();
  for (const ch of [...allChars, ...(session.sessionCharacters ?? [])]) {
    charById.set(ch.id, ch);
  }
  const gmById = new Map(allGms.map((g) => [g.id, g]));

  const femalePool = ["F1", "F2", "F3", "F4", "F5"];
  const malePool = ["M1", "M2", "M3", "M4", "M5"];
  const assignedVoice = new Map<string, string>();
  let femaleIdx = 0;
  let maleIdx = 0;

  const pickVoiceForMsg = (msg: { kind: string; speakerId?: string; speakerName: string }): string => {
    const key = msg.kind === "narrator"
      ? `gm:${msg.speakerId || session.gameMasterId}`
      : msg.kind === "user"
      ? `user:${msg.speakerId || "player"}`
      : `char:${msg.speakerId || msg.speakerName}`;
    const existing = assignedVoice.get(key);
    if (existing) return existing;

    let gender = "male";
    if (msg.kind === "narrator") {
      gender = gmById.get(msg.speakerId || session.gameMasterId)?.voiceGender || "male";
    } else if (msg.kind === "character") {
      gender = charById.get(msg.speakerId || "")?.voiceGender || "female";
    }
    const voice = gender === "female" ? femalePool[femaleIdx++ % femalePool.length] : malePool[maleIdx++ % malePool.length];
    assignedVoice.set(key, voice);
    return voice;
  };

  const speakable = session.messages.filter((m) => m.kind !== "image" && m.content.trim().length > 0);
  if (speakable.length === 0) {
    return c.json({ error: "Keine vorlesbaren Nachrichten in dieser Session." }, 400);
  }

  const tasks: { text: string; voice: string; pauseAfterMs: number }[] = [];
  for (let mIdx = 0; mIdx < speakable.length; mIdx++) {
    const msg = speakable[mIdx];
    const nextMsg = speakable[mIdx + 1];
    const voice = pickVoiceForMsg(msg);
    const chunks = splitTtsTextChunks(msg.content, 220);
    for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
      const isLastChunkOfMsg = cIdx === chunks.length - 1;
      let pauseAfterMs = 180;
      if (isLastChunkOfMsg) {
        if (!nextMsg) pauseAfterMs = 400;
        else if (nextMsg.speakerName === msg.speakerName) pauseAfterMs = 350;
        else pauseAfterMs = 650;
      }
      tasks.push({ text: chunks[cIdx], voice, pauseAfterMs });
    }
  }

  if (tasks.length === 0) {
    return c.json({ error: "Keine vorlesbaren Text-Blöcke gefunden." }, 400);
  }

  const jobId = crypto.randomUUID().slice(0, 12);
  const safeBaseName = slugifyName(session.title || session.id) || session.id;
  const job: AudioExportJob = {
    id: jobId,
    sessionId: session.id,
    status: "running",
    phase: "synthesizing",
    doneChunks: 0,
    totalChunks: tasks.length,
    fileName: `${safeBaseName}.mp3`,
    contentType: "audio/mpeg",
    createdAt: Date.now(),
  };
  audioExportJobs.set(jobId, job);

  (async () => {
    const pcmSegments: { pcm: Uint8Array; pauseAfterMs: number }[] = [];
    let sampleRate = 44100;
    let numChannels = 1;
    let bitsPerSample = 16;

    try {
      for (const task of tasks) {
        const audio = await getOrSynthesizeTts(baseUrl, task.text, task.voice, 1.0);
        const parsedWav = extractWavPcmData(audio.bytes);
        if (parsedWav) {
          sampleRate = parsedWav.sampleRate;
          numChannels = parsedWav.numChannels;
          bitsPerSample = parsedWav.bitsPerSample;
          pcmSegments.push({ pcm: parsedWav.pcm, pauseAfterMs: task.pauseAfterMs });
        }
        job.doneChunks += 1;
      }

      if (pcmSegments.length === 0) {
        throw new Error("Konnte keine gültigen Audio-Segmente erzeugen.");
      }

      job.phase = "encoding";
      const stitchedWav = buildStitchedWav(pcmSegments, sampleRate, numChannels, bitsPerSample);
      const mp3Bytes = await convertWavToMp3(stitchedWav);
      if (mp3Bytes) {
        job.bytes = mp3Bytes;
        job.contentType = "audio/mpeg";
        job.fileName = `${safeBaseName}.mp3`;
      } else {
        job.bytes = stitchedWav;
        job.contentType = "audio/wav";
        job.fileName = `${safeBaseName}.wav`;
      }
      await saveSessionAudioExport(session.id, job.fileName, job.contentType, job.bytes);
      job.phase = "done";
      job.status = "done";
    } catch (err) {
      job.phase = "error";
      job.status = "error";
      job.error = err instanceof Error ? err.message : "Audio-Export fehlgeschlagen";
    }
  })();

  return c.json({ jobId, totalChunks: tasks.length }, 202);
});

skaldApi.get("/sessions/:id/export-audio/latest", async (c) => {
  const sessionId = c.req.param("id");
  if (c.req.query("meta") === "1") {
    const meta = await readSessionAudioExportMeta(sessionId);
    if (!meta) return c.json({ available: false });
    return c.json({ available: true, ...meta });
  }
  const exported = await readSessionAudioExportFile(sessionId);
  if (!exported) return c.json({ error: "Noch kein gespeicherter Audio-Export vorhanden" }, 404);
  return new Response(exported.bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": exported.meta.contentType,
      "Content-Disposition": `attachment; filename="${exported.meta.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
});

skaldApi.get("/sessions/:id/export-audio/:jobId", (c) => {
  const job = audioExportJobs.get(c.req.param("jobId"));
  if (!job || job.sessionId !== c.req.param("id")) {
    return c.json({ error: "Export-Job nicht gefunden" }, 404);
  }
  const percent = job.totalChunks > 0 ? Math.round((job.doneChunks / job.totalChunks) * 100) : 0;
  return c.json({
    jobId: job.id,
    status: job.status,
    phase: job.phase,
    doneChunks: job.doneChunks,
    totalChunks: job.totalChunks,
    percent,
    fileName: job.fileName,
    error: job.error || "",
  });
});

skaldApi.get("/sessions/:id/export-audio/:jobId/download", (c) => {
  const job = audioExportJobs.get(c.req.param("jobId"));
  if (!job || job.sessionId !== c.req.param("id")) {
    return c.json({ error: "Export-Job nicht gefunden" }, 404);
  }
  if (job.status !== "done" || !job.bytes) {
    return c.json({ error: job.error || "Audio noch nicht fertig" }, 409);
  }
  const bytes = job.bytes;
  setTimeout(() => audioExportJobs.delete(job.id), 30000);
  return new Response(bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": job.contentType,
      "Content-Disposition": `attachment; filename="${job.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
});

skaldApi.post("/tts/speak", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ttsSpeakBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Ungültige TTS-Anfrage" }, 400);
  }

  const { url: baseUrl, available } = await resolveSupertonicBaseUrl(false);
  if (!available && !Deno.env.get("SUPERTONIC_URL")?.trim()) {
    return c.json({ error: "Supertonic ist lokal nicht erreichbar (Port 8088)." }, 502);
  }
  const { text, voice, speed } = parsed.data;
  try {
    const audio = await getOrSynthesizeTts(baseUrl, text, voice, speed);
    return new Response(audio.bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": audio.contentType,
        "Cache-Control": "public, max-age=3600",
        "X-TTS-Cache": audio.cacheHit ? "HIT" : "MISS",
      },
    });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Supertonic nicht erreichbar" },
      502,
    );
  }
});

// Assets
skaldApi.get("/assets/:file", async (c) => {
  const asset = await readAssetBytes(c.req.param("file"));
  if (!asset) return c.text("Not found", 404);
  return new Response(asset.bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": asset.contentType,
      "Cache-Control": "public, max-age=86400",
    },
  });
});
