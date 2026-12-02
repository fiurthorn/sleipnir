/**
 * @project Sleipnir Stack / Notemate Collections API
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { Sleipnir, SleipnirContext } from "@sleipnir/core";
import type { CollectionField, CollectionStorage, CreateCollectionInput, UpdateCollectionSchemaInput } from "../services/collections.ts";

export function collectionsApi(
  app: Sleipnir,
  collections: CollectionStorage,
  basePath?: string,
): void {
  const api = app.basePath(basePath ? `${basePath}/api/collections` : "/api/collections");

  api.get("/", async (c: SleipnirContext) => {
    try {
      const list = await collections.listCollections();
      return c.json({ collections: list });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Fehler beim Laden" }, 500);
    }
  });

  api.post("/", async (c: SleipnirContext) => {
    try {
      const body = (await c.req.json()) as CreateCollectionInput;
      const created = await collections.createCollection(body);
      return c.json({ collection: created }, 201);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : "Erstellen fehlgeschlagen" },
        400,
      );
    }
  });

  api.get("/:id", async (c: SleipnirContext) => {
    const id = c.req.param("id") ?? "";
    try {
      const query = c.req.query("q") ?? undefined;
      const sortBy = c.req.query("sortBy") ?? undefined;
      const sortDir = c.req.query("sortDir") === "asc" ? "asc" : "desc";
      const result = await collections.queryEntries(id, { query, sortBy, sortDir });
      return c.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sammlung nicht gefunden";
      return c.json({ error: msg }, msg.includes("nicht gefunden") ? 404 : 400);
    }
  });

  api.put("/:id", async (c: SleipnirContext) => {
    const id = c.req.param("id") ?? "";
    try {
      const body = (await c.req.json()) as UpdateCollectionSchemaInput;
      const updated = await collections.updateSchema(id, body);
      return c.json({ collection: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Aktualisieren fehlgeschlagen";
      return c.json({ error: msg }, msg.includes("nicht gefunden") ? 404 : 400);
    }
  });

  api.delete("/:id", async (c: SleipnirContext) => {
    const id = c.req.param("id") ?? "";
    try {
      await collections.deleteCollection(id);
      return c.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Löschen fehlgeschlagen";
      return c.json({ error: msg }, msg.includes("nicht gefunden") ? 404 : 400);
    }
  });

  api.get("/:id/csv", async (c: SleipnirContext) => {
    const id = c.req.param("id") ?? "";
    try {
      const csv = await collections.exportCsv(id);
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${id}.csv"`,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Export fehlgeschlagen";
      return c.json({ error: msg }, msg.includes("nicht gefunden") ? 404 : 400);
    }
  });

  api.post("/:id/entries", async (c: SleipnirContext) => {
    const id = c.req.param("id") ?? "";
    try {
      const body = (await c.req.json()) as { data?: Record<string, unknown> } & Record<string, unknown>;
      const rawData = body.data && typeof body.data === "object" ? body.data : body;
      const entry = await collections.addEntry(id, rawData);
      return c.json({ entry }, 201);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Eintrag ungültig";
      return c.json({ error: msg }, msg.includes("nicht gefunden") ? 404 : 400);
    }
  });

  api.put("/:id/entries/:entryId", async (c: SleipnirContext) => {
    const id = c.req.param("id") ?? "";
    const entryId = c.req.param("entryId") ?? "";
    try {
      const body = (await c.req.json()) as { data?: Record<string, unknown> } & Record<string, unknown>;
      const rawData = body.data && typeof body.data === "object" ? body.data : body;
      const entry = await collections.updateEntry(id, entryId, rawData);
      return c.json({ entry });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Aktualisieren fehlgeschlagen";
      return c.json({ error: msg }, msg.includes("nicht gefunden") ? 404 : 400);
    }
  });

  api.delete("/:id/entries/:entryId", async (c: SleipnirContext) => {
    const id = c.req.param("id") ?? "";
    const entryId = c.req.param("entryId") ?? "";
    try {
      await collections.deleteEntry(id, entryId);
      return c.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Löschen fehlgeschlagen";
      return c.json({ error: msg }, msg.includes("nicht gefunden") ? 404 : 400);
    }
  });
}

export type { CollectionField };
