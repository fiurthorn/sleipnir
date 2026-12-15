/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { MCP_ANNOTATIONS, mcpError, mcpJson, type McpServer, z } from "@sleipnir/core/mcp";
import type { CollectionStorage } from "../services/collections.ts";

/** Registriert alle MCP-Tools für strukturierte Datensammlungen. */
export function registerCollectionTools(server: McpServer, collections: CollectionStorage): void {
  const fieldSchema = z.object({
    key: z.string().min(1).describe("Technischer Feldname (z. B. 'datum', 'zaehlerstand')"),
    label: z.string().min(1).describe("Anzeigename (z. B. 'Zählerstand 1.8.0')"),
    type: z
      .enum(["string", "date", "datetime", "currency", "number", "integer", "list-of-x"])
      .describe("Feldtyp"),
    itemType: z
      .enum(["string", "date", "datetime", "currency", "number", "integer"])
      .optional()
      .describe("Basistyp bei list-of-x (Standard: string)"),
    unit: z.string().optional().describe("Optionale Einheit (z. B. 'kWh', 'm³', 'EUR')"),
    required: z.boolean().optional().describe("Pflichtfeld"),
  });

  server.tool(
    "collection_list",
    "Listet alle strukturierten Datensammlungen (Listen/Tabellen) in NoteMate auf.",
    {},
    MCP_ANNOTATIONS.readOnly,
    async () => {
      try {
        const list = await collections.listCollections();
        return mcpJson({ collections: list });
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Fehler beim Laden der Sammlungen");
      }
    },
  );

  server.tool(
    "collection_create",
    "Legt eine neue strukturierte Datensammlung mit typisiertem Schema an (string, date, datetime, currency, number, integer, list-of-x).",
    {
      id: z.string().optional().describe("Optionale ID (wird sonst aus title erzeugt)"),
      title: z.string().min(1).describe("Titel der Sammlung (z. B. 'Stromzähler')"),
      description: z.string().optional().describe("Optionale Beschreibung"),
      fields: z.array(fieldSchema).min(1).describe("Spalten/Felder der Sammlung"),
    },
    MCP_ANNOTATIONS.write,
    async ({ id, title, description, fields }) => {
      try {
        const created = await collections.createCollection({ id, title, description, fields });
        return mcpJson({ collection: created });
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Sammlung konnte nicht erstellt werden");
      }
    },
  );

  server.tool(
    "collection_update_schema",
    "Aktualisiert Titel, Beschreibung oder Felder einer bestehenden Datensammlung.",
    {
      collectionId: z.string().min(1).describe("ID der Sammlung"),
      title: z.string().optional().describe("Neuer Titel"),
      description: z.string().optional().describe("Neue Beschreibung"),
      fields: z.array(fieldSchema).min(1).optional().describe("Aktualisierte Feldliste"),
    },
    MCP_ANNOTATIONS.write,
    async ({ collectionId, title, description, fields }) => {
      try {
        const updated = await collections.updateSchema(collectionId, { title, description, fields });
        return mcpJson({ collection: updated });
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Schema konnte nicht aktualisiert werden");
      }
    },
  );

  server.tool(
    "collection_query",
    "Liest Schema und Einträge einer Datensammlung aus (mit optionalem Suchfilter und Sortierung).",
    {
      collectionId: z.string().min(1).describe("ID der Sammlung"),
      query: z.string().optional().describe("Optionaler Volltextfilter"),
      sortBy: z.string().optional().describe("Feld-Key oder 'createdAt'"),
      sortDir: z.enum(["asc", "desc"]).optional().describe("Sortierrichtung"),
      limit: z.number().int().positive().max(500).optional().describe("Max. Anzahl Einträge"),
    },
    MCP_ANNOTATIONS.readOnly,
    async ({ collectionId, query, sortBy, sortDir, limit }) => {
      try {
        const result = await collections.queryEntries(collectionId, {
          query,
          sortBy,
          sortDir,
          limit,
        });
        return mcpJson(result);
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Abfrage fehlgeschlagen");
      }
    },
  );

  server.tool(
    "collection_add_entry",
    "Fügt einen neuen Eintrag zu einer Datensammlung hinzu und validiert alle Felder gegen das Schema.",
    {
      collectionId: z.string().min(1).describe("ID der Sammlung"),
      data: z.record(z.string(), z.unknown()).describe("Feldwerte gemäß Schema"),
    },
    MCP_ANNOTATIONS.write,
    async ({ collectionId, data }) => {
      try {
        const entry = await collections.addEntry(collectionId, data);
        return mcpJson({ entry });
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Eintrag konnte nicht gespeichert werden");
      }
    },
  );

  server.tool(
    "collection_update_entry",
    "Aktualisiert einen bestehenden Eintrag in einer Datensammlung.",
    {
      collectionId: z.string().min(1).describe("ID der Sammlung"),
      entryId: z.string().min(1).describe("ID des Eintrags"),
      data: z.record(z.string(), z.unknown()).describe("Zu aktualisierende Feldwerte"),
    },
    MCP_ANNOTATIONS.write,
    async ({ collectionId, entryId, data }) => {
      try {
        const entry = await collections.updateEntry(collectionId, entryId, data);
        return mcpJson({ entry });
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Eintrag konnte nicht aktualisiert werden");
      }
    },
  );

  server.tool(
    "collection_delete_entry",
    "Löscht einen Eintrag aus einer Datensammlung.",
    {
      collectionId: z.string().min(1).describe("ID der Sammlung"),
      entryId: z.string().min(1).describe("ID des Eintrags"),
    },
    MCP_ANNOTATIONS.destructive,
    async ({ collectionId, entryId }) => {
      try {
        await collections.deleteEntry(collectionId, entryId);
        return mcpJson({ deleted: true, entryId });
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Eintrag konnte nicht gelöscht werden");
      }
    },
  );
}
