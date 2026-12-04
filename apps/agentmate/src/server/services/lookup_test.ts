/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals, assertRejects } from "@std/assert";
import type { ToolSet } from "ai";
import { type LookupToolPool, resolveIdAcrossDomains } from "./lookup.ts";

function makeMcpTool(
  handler: (args: Record<string, unknown>) => unknown | Promise<unknown>,
): ToolSet[string] {
  return {
    description: "mock",
    inputSchema: {} as ToolSet[string]["inputSchema"],
    execute: async (args: unknown) => {
      try {
        const data = await handler((args ?? {}) as Record<string, unknown>);
        return {
          content: [{ type: "text", text: JSON.stringify(data) }],
        };
      } catch (err) {
        return {
          isError: true,
          content: [{ type: "text", text: err instanceof Error ? err.message : "error" }],
        };
      }
    },
  };
}

function createMockPool(): LookupToolPool {
  const tools: ToolSet = {
    scanmate_get_document: makeMcpTool(({ id }) => {
      if (id === "doc-123") {
        return {
          id: "doc-123",
          title: "Stromrechnung EON",
          targetPath: "Rechnung/EON/2026",
          ocrText: "Rechnungsbetrag 120 EUR",
        };
      }
      throw new Error("Dokument nicht gefunden");
    }),
    scanmate_list_pending: makeMcpTool(() => ({
      pending: [{ id: "pend-42", label: "Kassenbon", pageCount: 1 }],
    })),
    notemate_read_note: makeMcpTool(({ path }) => {
      if (path === "Rezepte/Pasta.md") {
        return {
          path: "Rezepte/Pasta.md",
          title: "Pasta",
          content: "# Pasta\n...",
        };
      }
      throw new Error("Notiz nicht gefunden");
    }),
    kanban_list_boards: makeMcpTool(() => ({
      boards: [{ id: "projekte", title: "Projekte" }],
    })),
    kanban_get_board: makeMcpTool(({ boardId }) => {
      if (boardId === "projekte") {
        return {
          id: "projekte",
          title: "Projekte",
          cards: [{ id: "card-7", title: "MCP Lookup bauen", column: "In Arbeit" }],
        };
      }
      throw new Error("Board nicht gefunden");
    }),
    collection_list: makeMcpTool(() => ({
      collections: [{ id: "strom", title: "Stromzähler" }],
    })),
    collection_query: makeMcpTool(({ collectionId }) => {
      if (collectionId === "strom") {
        return {
          entries: [{ id: "entry-9", title: "Ablesung Dezember", value: 12345 }],
        };
      }
      throw new Error("Sammlung nicht gefunden");
    }),
  };

  return {
    tools,
    statuses: [
      { id: "scanmate", name: "ScanMate", url: "http://localhost:3004/mcp", connected: true, toolCount: 2 },
      { id: "notemate", name: "NoteMate", url: "http://localhost:3003/mcp", connected: true, toolCount: 5 },
    ],
    closeAll: async () => {},
  };
}

Deno.test("resolveIdAcrossDomains - rejects empty id", async () => {
  await assertRejects(
    () => resolveIdAcrossDomains("   ", createMockPool()),
    Error,
    "ID darf nicht leer sein",
  );
});

Deno.test("resolveIdAcrossDomains - resolves ScanMate document and pending scan", async () => {
  const pool = createMockPool();

  const docRes = await resolveIdAcrossDomains("doc-123", pool);
  assertEquals(docRes.found, true);
  assertEquals(docRes.matchCount, 1);
  assertEquals(docRes.matches[0].domain, "scanmate");
  assertEquals(docRes.matches[0].entityType, "document");
  assertEquals(docRes.matches[0].location, "Archiv/Rechnung/EON/2026/doc-123");
  assertEquals(docRes.matches[0].title, "Stromrechnung EON");

  const pendingRes = await resolveIdAcrossDomains("pend-42", pool);
  assertEquals(pendingRes.found, true);
  assertEquals(pendingRes.matches[0].domain, "scanmate");
  assertEquals(pendingRes.matches[0].entityType, "pending_scan");
  assertEquals(pendingRes.matches[0].location, "Agent-Inbox/pend-42");
});

Deno.test("resolveIdAcrossDomains - resolves NoteMate note, kanban card, and collection entry", async () => {
  const pool = createMockPool();

  const noteRes = await resolveIdAcrossDomains("Rezepte/Pasta", pool);
  assertEquals(noteRes.found, true);
  assertEquals(noteRes.matches[0].domain, "notemate");
  assertEquals(noteRes.matches[0].entityType, "note");
  assertEquals(noteRes.matches[0].location, "Rezepte/Pasta.md");

  const cardRes = await resolveIdAcrossDomains("card-7", pool);
  assertEquals(cardRes.found, true);
  assertEquals(cardRes.matches[0].domain, "notemate");
  assertEquals(cardRes.matches[0].entityType, "kanban_card");
  assertEquals(cardRes.matches[0].location, "Kanban/projekte/In Arbeit");

  const entryRes = await resolveIdAcrossDomains("entry-9", pool);
  assertEquals(entryRes.found, true);
  assertEquals(entryRes.matches[0].domain, "notemate");
  assertEquals(entryRes.matches[0].entityType, "collection_entry");
  assertEquals(entryRes.matches[0].location, "Sammlungen/strom/entry-9");
});

Deno.test("resolveIdAcrossDomains - reports offline domains and missing IDs", async () => {
  const pool = createMockPool();
  pool.statuses[0] = {
    id: "scanmate",
    name: "ScanMate",
    url: "http://localhost:3004/mcp",
    connected: false,
    toolCount: 0,
    error: "Connection refused",
  };

  const cardRes = await resolveIdAcrossDomains("card-7", pool);
  assertEquals(cardRes.found, true);
  assertEquals(cardRes.matches[0].domain, "notemate");
  assertEquals(cardRes.errors.length, 1);
  assertEquals(cardRes.errors[0].domain, "scanmate");

  const missingRes = await resolveIdAcrossDomains("does-not-exist", pool);
  assertEquals(missingRes.found, false);
  assertEquals(missingRes.matchCount, 0);
});
