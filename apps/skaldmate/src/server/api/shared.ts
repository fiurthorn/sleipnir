/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { Context, Hono } from "hono";
import { z } from "zod";
import { saveDataUrlAsAsset } from "../services/image.ts";
import { EntityInUseError } from "../services/storage.ts";
import { appendGalleryEntry, type ImageArchiveEntry, type ImageArchiveKind, imageArchiveKindSchema } from "../services/types.ts";

export const imagePromptBody = z.object({
  prompt: z.string().optional(),
  imageModelId: z.string().optional(),
});

export const galleryUploadBody = z.object({
  dataUrl: z.string().startsWith("data:image/"),
  kind: imageArchiveKindSchema.optional(),
  label: z.string().max(120).optional(),
  activate: z.boolean().optional().default(true),
});

export const galleryActivateBody = z.object({
  fileName: z.string().min(1),
  kind: imageArchiveKindSchema.optional(),
});

/**
 * Ensures any previous active image and the new image are both stored in gallery.
 */
export function buildGalleryWithImage(
  gallery: ImageArchiveEntry[] | undefined,
  previousFile: string | undefined,
  newFile: string,
  kind: ImageArchiveKind,
  prompt?: string,
  label?: string,
): ImageArchiveEntry[] {
  let next = gallery ?? [];
  if (previousFile && !next.some((item) => item.fileName === previousFile)) {
    next = appendGalleryEntry(next, { fileName: previousFile, kind });
  }
  return appendGalleryEntry(next, { fileName: newFile, kind, prompt, label });
}

interface GalleryEntityBase {
  id: string;
  gallery?: ImageArchiveEntry[];
  portraitFile?: string;
  imageFile?: string;
  mapFile?: string;
}

function applyActiveField<T extends GalleryEntityBase>(
  entity: T,
  kind: ImageArchiveKind,
  fileName: string | undefined,
): T {
  if (kind === "map") return { ...entity, mapFile: fileName };
  if (kind === "image") return { ...entity, imageFile: fileName };
  return { ...entity, portraitFile: fileName };
}

/**
 * Registers shared upload, activate, and delete gallery routes for an entity type.
 */
export function registerGalleryRoutes<T extends GalleryEntityBase>(
  router: Hono,
  basePath: string,
  options: {
    notFoundMsg: string;
    filePrefix: string;
    defaultKind: ImageArchiveKind;
    getEntity: (id: string) => Promise<T | null>;
    saveEntity: (entity: T) => Promise<T>;
  },
): void {
  router.post(`${basePath}/:id/gallery/upload`, async (c) => {
    const entity = await options.getEntity(c.req.param("id"));
    if (!entity) return c.json({ error: options.notFoundMsg }, 404);
    const parsed = galleryUploadBody.safeParse(await c.req.json().catch(() => undefined));
    if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

    const kind = parsed.data.kind ?? options.defaultKind;
    const prefix = kind === "map" ? `${options.filePrefix}map` : options.filePrefix;
    const classDir = basePath.replace(/^\//, "");
    const fileName = await saveDataUrlAsAsset(
      parsed.data.dataUrl,
      `${classDir}/${entity.id}/${prefix}_${entity.id}`,
    );
    const previousFile = kind === "map" ? entity.mapFile : kind === "image" ? entity.imageFile : entity.portraitFile;
    const gallery = buildGalleryWithImage(
      entity.gallery,
      previousFile,
      fileName,
      kind,
      undefined,
      parsed.data.label?.trim() || undefined,
    );
    const base = { ...entity, gallery } as T;
    const updated = await options.saveEntity(
      parsed.data.activate ? applyActiveField(base, kind, fileName) : base,
    );
    return c.json({ item: updated, fileName });
  });

  router.post(`${basePath}/:id/gallery/activate`, async (c) => {
    const entity = await options.getEntity(c.req.param("id"));
    if (!entity) return c.json({ error: options.notFoundMsg }, 404);
    const parsed = galleryActivateBody.safeParse(await c.req.json().catch(() => undefined));
    if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

    const entry = (entity.gallery ?? []).find((item) => item.fileName === parsed.data.fileName);
    if (!entry) return c.json({ error: "Bild nicht im Archiv gefunden" }, 404);

    const kind = parsed.data.kind ?? entry.kind ?? options.defaultKind;
    const previousFile = kind === "map" ? entity.mapFile : kind === "image" ? entity.imageFile : entity.portraitFile;
    const gallery = buildGalleryWithImage(entity.gallery, previousFile, entry.fileName, kind);
    const updated = await options.saveEntity(
      applyActiveField({ ...entity, gallery } as T, kind, entry.fileName),
    );
    return c.json({ item: updated });
  });

  router.delete(`${basePath}/:id/gallery`, async (c) => {
    const entity = await options.getEntity(c.req.param("id"));
    if (!entity) return c.json({ error: options.notFoundMsg }, 404);
    const fileName = c.req.query("file")?.trim() ?? "";
    if (!fileName) return c.json({ error: "Dateipfad fehlt" }, 400);
    const nextGallery = (entity.gallery ?? []).filter((item) => item.fileName !== fileName);
    let next: T = { ...entity, gallery: nextGallery };
    if (next.portraitFile === fileName) next = { ...next, portraitFile: undefined };
    if (next.imageFile === fileName) next = { ...next, imageFile: undefined };
    if (next.mapFile === fileName) next = { ...next, mapFile: undefined };
    const updated = await options.saveEntity(next);
    return c.json({ item: updated });
  });

  router.delete(`${basePath}/:id/gallery/:fileName`, async (c) => {
    const entity = await options.getEntity(c.req.param("id"));
    if (!entity) return c.json({ error: options.notFoundMsg }, 404);
    const fileName = decodeURIComponent(c.req.param("fileName") ?? "");
    const nextGallery = (entity.gallery ?? []).filter((item) => item.fileName !== fileName);
    let next: T = { ...entity, gallery: nextGallery };
    if (next.portraitFile === fileName) next = { ...next, portraitFile: undefined };
    if (next.imageFile === fileName) next = { ...next, imageFile: undefined };
    if (next.mapFile === fileName) next = { ...next, mapFile: undefined };
    const updated = await options.saveEntity(next);
    return c.json({ item: updated });
  });
}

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
