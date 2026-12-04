/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { ToolSet } from "ai";
import { loadAgentConfig } from "./config.ts";
import { connectMcpPool, invokeMcpTool, type McpServerStatus, parseMcpJsonText } from "./mcp-client.ts";

export type LookupDomain = "scanmate" | "notemate";

export interface LookupMatch {
  domain: LookupDomain;
  entityType: string;
  id: string;
  location: string;
  title?: string;
  content: unknown;
}

export interface LookupDomainError {
  domain: string;
  message: string;
}

export interface LookupResult {
  queryId: string;
  found: boolean;
  matchCount: number;
  matches: LookupMatch[];
  checkedDomains: string[];
  errors: LookupDomainError[];
}

export interface LookupToolPool {
  tools: ToolSet;
  statuses: McpServerStatus[];
  closeAll: () => Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(obj: Record<string, unknown>, key: string): string | undefined {
  const val = obj[key];
  return typeof val === "string" && val.trim().length > 0 ? val : undefined;
}

async function tryInvokeJson<T>(
  tools: ToolSet,
  toolName: string,
  args: Record<string, unknown>,
): Promise<T | null> {
  if (!tools[toolName]) return null;
  try {
    const raw = await invokeMcpTool(tools, toolName, args);
    return parseMcpJsonText<T>(raw);
  } catch {
    return null;
  }
}

async function lookupInScanmate(tools: ToolSet, id: string): Promise<LookupMatch[]> {
  const matches: LookupMatch[] = [];

  const doc = await tryInvokeJson<Record<string, unknown>>(tools, "scanmate_get_document", { id });
  if (doc && isRecord(doc)) {
    const targetPath = readString(doc, "targetPath");
    const docId = readString(doc, "id") ?? id;
    matches.push({
      domain: "scanmate",
      entityType: "document",
      id: docId,
      location: targetPath ? `Archiv/${targetPath}/${docId}` : `Archiv/${docId}`,
      title: readString(doc, "title"),
      content: doc,
    });
  }

  const pendingRes = await tryInvokeJson<{ pending?: Array<Record<string, unknown>> }>(
    tools,
    "scanmate_list_pending",
    {},
  );
  const pendingItem = pendingRes?.pending?.find((item) => readString(item, "id") === id);
  if (pendingItem) {
    matches.push({
      domain: "scanmate",
      entityType: "pending_scan",
      id,
      location: `Agent-Inbox/${id}`,
      title: readString(pendingItem, "label") ?? id,
      content: pendingItem,
    });
  }

  return matches;
}

async function lookupNotemateNote(tools: ToolSet, id: string): Promise<LookupMatch | null> {
  const candidates = id.endsWith(".md") ? [id] : [id, `${id}.md`];
  for (const path of candidates) {
    const note = await tryInvokeJson<Record<string, unknown>>(tools, "notemate_read_note", { path });
    if (note && isRecord(note)) {
      const resolvedPath = readString(note, "path") ?? path;
      return {
        domain: "notemate",
        entityType: "note",
        id: resolvedPath,
        location: resolvedPath,
        title: readString(note, "title") ?? resolvedPath,
        content: note,
      };
    }
  }
  return null;
}

async function lookupNotemateKanban(tools: ToolSet, id: string): Promise<LookupMatch[]> {
  const matches: LookupMatch[] = [];
  const boardList = await tryInvokeJson<{ boards?: Array<Record<string, unknown>> }>(
    tools,
    "kanban_list_boards",
    {},
  );
  if (!boardList?.boards) return matches;

  await Promise.all(
    boardList.boards.map(async (boardMeta) => {
      const boardId = readString(boardMeta, "id");
      if (!boardId) return;

      const board = await tryInvokeJson<Record<string, unknown>>(tools, "kanban_get_board", {
        boardId,
      });
      if (!board || !isRecord(board)) return;

      if (boardId === id) {
        matches.push({
          domain: "notemate",
          entityType: "kanban_board",
          id: boardId,
          location: `Kanban/${boardId}`,
          title: readString(board, "title") ?? boardId,
          content: board,
        });
      }

      const cards = Array.isArray(board.cards) ? board.cards : [];
      for (const card of cards) {
        if (!isRecord(card)) continue;
        if (readString(card, "id") !== id) continue;
        const column = readString(card, "column") ?? "unknown";
        matches.push({
          domain: "notemate",
          entityType: "kanban_card",
          id,
          location: `Kanban/${boardId}/${column}`,
          title: readString(card, "title"),
          content: card,
        });
      }
    }),
  );

  return matches;
}

async function lookupNotemateCollections(tools: ToolSet, id: string): Promise<LookupMatch[]> {
  const matches: LookupMatch[] = [];
  const colList = await tryInvokeJson<{ collections?: Array<Record<string, unknown>> }>(
    tools,
    "collection_list",
    {},
  );
  if (!colList?.collections) return matches;

  await Promise.all(
    colList.collections.map(async (colMeta) => {
      const collectionId = readString(colMeta, "id");
      if (!collectionId) return;

      const queried = await tryInvokeJson<Record<string, unknown>>(tools, "collection_query", {
        collectionId,
        limit: 500,
      });
      if (!queried || !isRecord(queried)) return;

      if (collectionId === id) {
        matches.push({
          domain: "notemate",
          entityType: "collection",
          id: collectionId,
          location: `Sammlungen/${collectionId}`,
          title: readString(colMeta, "title") ?? collectionId,
          content: queried,
        });
      }

      const entries = Array.isArray(queried.entries) ? queried.entries : [];
      for (const entry of entries) {
        if (!isRecord(entry)) continue;
        if (readString(entry, "id") !== id) continue;
        matches.push({
          domain: "notemate",
          entityType: "collection_entry",
          id,
          location: `Sammlungen/${collectionId}/${id}`,
          title: readString(entry, "title") ?? readString(entry, "name") ?? id,
          content: entry,
        });
      }
    }),
  );

  return matches;
}

async function lookupInNotemate(tools: ToolSet, id: string): Promise<LookupMatch[]> {
  const [noteMatch, kanbanMatches, collectionMatches] = await Promise.all([
    lookupNotemateNote(tools, id),
    lookupNotemateKanban(tools, id),
    lookupNotemateCollections(tools, id),
  ]);

  const matches: LookupMatch[] = [];
  if (noteMatch) matches.push(noteMatch);
  matches.push(...kanbanMatches, ...collectionMatches);
  return matches;
}

/**
 * Resolves an arbitrary ID across all connected Sleipnir MCP domains (ScanMate, NoteMate)
 * and returns where it lives, what domain it belongs to, and its full content.
 */
export async function resolveIdAcrossDomains(
  rawId: string,
  poolOverride?: LookupToolPool,
): Promise<LookupResult> {
  const queryId = rawId.trim();
  if (!queryId) {
    throw new Error("ID darf nicht leer sein");
  }

  const pool = poolOverride ?? (await connectMcpPool(loadAgentConfig().mcpServers));
  const shouldClose = !poolOverride;

  try {
    const errors: LookupDomainError[] = pool.statuses
      .filter((s) => !s.connected)
      .map((s) => ({
        domain: s.id,
        message: s.error ?? "MCP-Server nicht erreichbar",
      }));

    const checkedDomains = pool.statuses.filter((s) => s.connected).map((s) => s.id);

    const [scanmateMatches, notemateMatches] = await Promise.all([
      lookupInScanmate(pool.tools, queryId),
      lookupInNotemate(pool.tools, queryId),
    ]);

    const matches = [...scanmateMatches, ...notemateMatches];

    return {
      queryId,
      found: matches.length > 0,
      matchCount: matches.length,
      matches,
      checkedDomains,
      errors,
    };
  } finally {
    if (shouldClose) {
      await pool.closeAll();
    }
  }
}
