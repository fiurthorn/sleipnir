/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { McpServer } from "@sleipnir/core/mcp";
import { VERSION } from "../../../../packages/sleipnir/src/version.g.ts";
import { registerCollectionTools } from "./mcp/collections-tools.ts";
import { registerKanbanTools } from "./mcp/kanban-tools.ts";
import { registerMailTools } from "./mcp/mail-tools.ts";
import { registerNoteTools } from "./mcp/notes-tools.ts";
import type { CollectionStorage } from "./services/collections.ts";
import type { KanbanStorage } from "./services/kanban.ts";
import type { MailService } from "./services/mail/service.ts";
import type { NoteStorage } from "./services/storage.ts";

/** Erstellt und konfiguriert den Notemate-MCP-Server inkl. Notiz-, Kanban-, Sammlungs- und Mail-Tools. */
export function createNotemateMcpServer(
  storage: NoteStorage,
  kanban?: KanbanStorage,
  collections?: CollectionStorage,
  mailService?: MailService,
): McpServer {
  const server = new McpServer({
    name: "notemate",
    version: VERSION,
  });

  registerNoteTools(server, storage);
  if (kanban) registerKanbanTools(server, kanban);
  if (collections) registerCollectionTools(server, collections);
  if (mailService) registerMailTools(server, mailService);

  return server;
}
