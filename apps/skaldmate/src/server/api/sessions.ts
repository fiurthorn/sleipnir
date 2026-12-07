/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { stringify as stringifyYaml } from "@std/yaml";
import { Hono } from "hono";
import { z } from "zod";
import { buildSessionPromptPreview, initializeSceneSession } from "../services/director.ts";
import { expandMacros } from "../services/macros.ts";
import {
  deleteSession,
  getGameMaster,
  getLocation,
  getPersona,
  getSession,
  listCharacters,
  listSessions,
  saveSession,
  slugifyName,
} from "../services/storage.ts";
import { parseOptionalJsonBody } from "./shared.ts";

const createSessionBody = z.object({
  title: z.string().min(1),
  locationId: z.string().min(1),
  personaId: z.string().optional(),
  characterIds: z.array(z.string()).default([]),
  gameMasterId: z.string().min(1).default("chronist"),
  modelId: z.string().optional(),
  imageModelId: z.string().optional(),
  allowExtras: z.boolean().nullable().optional(),
  allowLocations: z.boolean().nullable().optional(),
  storyTime: z.string().default(""),
  sceneState: z.string().default(""),
  inventory: z.array(z.string()).default([]),
  gmNotes: z.string().default(""),
  openingMessage: z.string().optional(),
});

const cloneSessionBody = z.object({
  title: z.string().min(1).optional(),
  includeHistory: z.boolean().optional().default(true),
});

const exportNotemateBody = z.object({
  path: z
    .string()
    .trim()
    .min(1)
    .refine(
      (val) => !val.startsWith("/") && !val.includes("..") && !val.includes("\0"),
      "Ungültiger Zielpfad",
    )
    .optional(),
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
  allowLocations: z.boolean().nullable().optional(),
  storyTime: z.string().optional(),
  sceneState: z.string().optional(),
  compressedSummary: z.string().optional(),
});

async function buildSessionMarkdown(
  sessionId: string,
): Promise<{ title: string; markdown: string } | null> {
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
  ].filter(
    (line, idx, arr) => !(line === "" && arr[idx - 1] === "") && line !== undefined,
  );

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

async function postNoteToNotemate(
  path: string,
  content: string,
): Promise<{ ok: boolean; path: string; note?: unknown }> {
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
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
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

export const sessionRoutes = new Hono();

sessionRoutes.get("/sessions", async (c) => c.json({ items: await listSessions() }));

sessionRoutes.get("/sessions/:id", async (c) => {
  const item = await getSession(c.req.param("id"));
  return item ? c.json({ item }) : c.json({ error: "Szene nicht gefunden" }, 404);
});

sessionRoutes.get("/sessions/:id/prompt-preview", async (c) => {
  const session = await getSession(c.req.param("id"));
  if (!session) return c.json({ error: "Szene nicht gefunden" }, 404);
  const preview = await buildSessionPromptPreview(session);
  return c.json({ preview });
});

sessionRoutes.post("/sessions", async (c) => {
  const parsed = createSessionBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const [loc, persona] = await Promise.all([
    getLocation(parsed.data.locationId),
    parsed.data.personaId ? getPersona(parsed.data.personaId) : Promise.resolve(null),
  ]);
  const now = new Date().toISOString();
  const { openingMessage, ...sessionData } = parsed.data;
  const variables: Record<string, string> = {};
  const expandedTitle = expandMacros(sessionData.title.trim(), {
    userName: persona?.name,
    vars: variables,
  }) || sessionData.title.trim();
  const created = await saveSession({
    ...sessionData,
    allowExtras: sessionData.allowExtras ?? undefined,
    allowLocations: sessionData.allowLocations ?? undefined,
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

sessionRoutes.post("/sessions/:id/clone", async (c) => {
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

sessionRoutes.get("/sessions/:id/markdown", async (c) => {
  const doc = await buildSessionMarkdown(c.req.param("id"));
  if (!doc) return c.json({ error: "Szene nicht gefunden" }, 404);
  return c.json(doc);
});

sessionRoutes.post("/sessions/:id/export-notemate", async (c) => {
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
    return c.json(
      { error: err instanceof Error ? err.message : "NoteMate-Export fehlgeschlagen" },
      502,
    );
  }
});

sessionRoutes.patch("/sessions/:id", async (c) => {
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
  const nextStoryTime = body.storyTime ?? existing.storyTime;
  const nextGmNotes = body.gmNotes ?? existing.gmNotes;
  const contextChanged = nextLocationId !== existing.locationId ||
    nextPersonaId !== existing.personaId ||
    nextSceneState !== existing.sceneState ||
    nextStoryTime !== existing.storyTime ||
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
    allowLocations: body.allowLocations === undefined ? existing.allowLocations : (body.allowLocations ?? undefined),
    storyTime: nextStoryTime,
    sceneState: nextSceneState,
    resolvedContext: contextChanged ? "" : existing.resolvedContext,
    compressedSummary: body.compressedSummary ?? existing.compressedSummary,
  });
  return c.json({ item: updated });
});

sessionRoutes.delete("/sessions/:id", async (c) => {
  const ok = await deleteSession(c.req.param("id"));
  return ok ? c.json({ ok: true }) : c.json({ error: "Nicht gefunden" }, 404);
});
