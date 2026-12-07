/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SleipnirContext } from "@sleipnir/core";

import { assets, cors, hsts, installSleipnirErrorReporting, Sleipnir, VERSION } from "@sleipnir/core";
import { mountMcp } from "@sleipnir/core/mcp";
import { compress } from "hono/compress";
import { secureHeaders } from "hono/secure-headers";
import { Index } from "../pages/Index.tsx";
import { NotesPage } from "../pages/Notes.tsx";
import { collectionsApi } from "./api/collections.ts";
import { kanbanApi } from "./api/kanban.ts";
import { notesApi } from "./api/notes.ts";
import { createNotemateMcpServer } from "./mcp.ts";
import { CollectionStorage } from "./services/collections.ts";
import { KanbanStorage } from "./services/kanban.ts";
import { NoteStorage } from "./services/storage.ts";

export default function App(basePath?: string, developMode: boolean = false) {
  console.log(
    `Starting Notemate with basePath: ${basePath ?? "none"} as ${developMode ? "development" : "production"} mode`,
  );

  const app = new Sleipnir().basePath(basePath ?? "");
  installSleipnirErrorReporting(app, "notemate");
  const storage = new NoteStorage();
  const kanban = new KanbanStorage();
  const collections = new CollectionStorage();

  app.use("*", hsts());
  app.use("*", compress());
  app.use("*", cors());
  app.use(
    "*",
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        fontSrc: ["'self'"],
        connectSrc: ["'self'", "*"],
        frameSrc: ["'self'"],
        upgradeInsecureRequests: [],
      },
    }),
  );

  // Main UI
  const rootHandler = (c: SleipnirContext) => c.html(<Index basePath={basePath} content={<NotesPage />} />);
  app.get("/", rootHandler);
  app.get("", rootHandler);

  // Notes, Kanban, Collections and Attachments API
  notesApi(app, storage, basePath);
  kanbanApi(app, kanban, basePath);
  collectionsApi(app, collections, basePath);

  // MCP Endpoint (Streamable HTTP)
  mountMcp(app, () => createNotemateMcpServer(storage, kanban, collections), "/mcp", {
    title: "NoteMate MCP",
    description: "Hierarchisches Markdown-Notizbuch lesen, durchsuchen und verwalten über Model Context Protocol.",
    workflowSteps: [
      "Struktur mit notemate_get_tree erkunden oder relevante Notizen per notemate_search finden.",
      "Einzelne Markdown-Notizen mit notemate_read_note auslesen und analysieren.",
      "Neue Notizen mit notemate_write_note anlegen; für Rezepte unter 'Rezepte/...' zwingend YAML-Frontmatter (`servings:`), `## Zutaten` als `| Menge | Einheit | Zutat |` / `| ----: | :------ | :---- |` und `## Zubereitung` einhalten, danach Tags per notemate_add_tags setzen.",
    ],
  });

  // Static Assets
  assets(app, basePath, VERSION, "./apps/notemate", developMode);

  return app;
}
