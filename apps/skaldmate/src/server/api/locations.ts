/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { generateText, Output } from "ai";
import { Hono } from "hono";
import { z } from "zod";
import { resolveTextModel } from "../services/director.ts";
import { buildLocationImagePrompt, buildLocationMapPrompt, generateAndSaveImage } from "../services/image.ts";
import { deleteLocation, getLocation, listLocations, saveLocation, slugifyName } from "../services/storage.ts";
import { buildGalleryWithImage, handleDeleteEntity, imagePromptBody, parseOptionalJsonBody, registerGalleryRoutes } from "./shared.ts";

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

const elaborateLocationBody = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  description: z.string().default(""),
  atmosphere: z.string().default(""),
  details: z.string().default(""),
  mapPrompt: z.string().default(""),
  modelId: z.string().optional(),
});

export const locationRoutes = new Hono();

locationRoutes.get("/locations", async (c) => c.json({ items: await listLocations() }));

locationRoutes.post("/locations", async (c) => {
  const parsed = locationBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const id = parsed.data.id || slugifyName(parsed.data.name, "loc");
  const existing = await getLocation(id);
  const item = await saveLocation({
    ...parsed.data,
    id,
    gallery: existing?.gallery ?? [],
  });
  return c.json({ item });
});

locationRoutes.delete("/locations/:id", (c) => handleDeleteEntity(c, deleteLocation));

registerGalleryRoutes(locationRoutes, "/locations", {
  notFoundMsg: "Ort nicht gefunden",
  filePrefix: "loc",
  defaultKind: "image",
  getEntity: getLocation,
  saveEntity: saveLocation,
});

locationRoutes.post("/locations/:id/image", async (c) => {
  const loc = await getLocation(c.req.param("id"));
  if (!loc) return c.json({ error: "Ort nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = imagePromptBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const prompt = parsed.data.prompt?.trim() ||
    loc.imagePrompt?.trim() ||
    buildLocationImagePrompt(loc);

  try {
    const fileName = await generateAndSaveImage({
      prompt,
      modelId: parsed.data.imageModelId,
      filePrefix: `locations/${loc.id}/loc_${loc.id}`,
      aspectRatio: "16:9",
    });
    const gallery = buildGalleryWithImage(
      loc.gallery,
      loc.imageFile,
      fileName,
      "image",
      prompt,
    );
    const updated = await saveLocation({
      ...loc,
      imageFile: fileName,
      imagePrompt: prompt,
      gallery,
    });
    return c.json({ item: updated, fileName });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Bildfehler" }, 500);
  }
});

locationRoutes.post("/locations/:id/map", async (c) => {
  const loc = await getLocation(c.req.param("id"));
  if (!loc) return c.json({ error: "Ort nicht gefunden" }, 404);
  const raw = await parseOptionalJsonBody(c);
  if (!raw.ok) return c.json({ error: "Ungültiger JSON-Body" }, 400);
  const parsed = imagePromptBody.safeParse(raw.data);
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);
  const allLocations = await listLocations();
  const childLocations = allLocations.filter((item) => item.parentId === loc.id);
  const prompt = parsed.data.prompt?.trim() ||
    loc.mapPrompt?.trim() ||
    buildLocationMapPrompt(loc, childLocations);

  try {
    const fileName = await generateAndSaveImage({
      prompt,
      modelId: parsed.data.imageModelId,
      filePrefix: `locations/${loc.id}/locmap_${loc.id}`,
      aspectRatio: "16:9",
    });
    const gallery = buildGalleryWithImage(
      loc.gallery,
      loc.mapFile,
      fileName,
      "map",
      prompt,
    );
    const updated = await saveLocation({
      ...loc,
      mapFile: fileName,
      mapPrompt: parsed.data.prompt?.trim() || loc.mapPrompt || "",
      gallery,
    });
    return c.json({ item: updated, fileName });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Kartenfehler" }, 500);
  }
});

locationRoutes.post("/locations/elaborate-map", async (c) => {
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
      mapPrompt: z.string().min(1).describe("Präziser englischer Bild-Prompt für eine Top-Down-Landkarte oder einen Grundriss dieses Ortes"),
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
    return c.json(
      { error: err instanceof Error ? err.message : "KI-Ausarbeitung fehlgeschlagen" },
      500,
    );
  }
});
