/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SleipnirContext } from "@sleipnir/core";
import { assets, cors, hsts, installSleipnirErrorReporting, Sleipnir, VERSION } from "@sleipnir/core";
import { mountMcp } from "@sleipnir/core/mcp";
import { compress } from "hono/compress";
import { secureHeaders } from "hono/secure-headers";
import { AgentPage } from "../pages/AgentPage.tsx";
import { Index } from "../pages/Index.tsx";
import { agentApi } from "./api/agent.ts";
import { createAgentmateMcpServer } from "./mcp.ts";

export default function App(basePath?: string, developMode: boolean = false) {
  console.log(
    `Starting Agentmate with basePath: ${basePath ?? "none"} as ${developMode ? "development" : "production"} mode`,
  );

  const app = new Sleipnir().basePath(basePath ?? "");
  installSleipnirErrorReporting(app, "agentmate");

  app.use("*", hsts());
  app.use("*", compress());
  app.use("*", cors());
  app.use(
    "*",
    secureHeaders({
      xFrameOptions: false,
      crossOriginResourcePolicy: false,
      crossOriginOpenerPolicy: "same-origin-allow-popups",
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://accounts.google.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://accounts.google.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        fontSrc: ["'self'"],
        connectSrc: ["'self'", "https://accounts.google.com", "*"],
        frameSrc: ["'self'", "https://accounts.google.com"],
      },
    }),
  );

  const rootHandler = (c: SleipnirContext) =>
    c.html(
      <Index
        basePath={basePath}
        content={<AgentPage />}
      />,
    );

  app.get("/", rootHandler);
  app.get("", rootHandler);

  app.route("/api", agentApi);

  mountMcp(app, () => createAgentmateMcpServer(), "/mcp", {
    title: "Agentmate MCP",
    description: "Domänenübergreifende ID-Auflösung & Orchestrierung über alle verbundenen Sleipnir-Apps.",
    workflowSteps: [
      "Mit agentmate_lookup_id eine beliebige ID (ScanMate-Dokument, Pending-Scan, NoteMate-Notiz, Kanban-Board/-Karte oder Sammlung/-Eintrag) auflösen.",
      "Die Antwort nennt eindeutig Domäne (domain), Speicherort (location) und den vollständigen Inhalt (content).",
    ],
  });

  assets(app, basePath, VERSION, "./apps/agentmate", developMode);

  app.get("*", (c: SleipnirContext) => c.text("Not found", 404));

  return app;
}
