/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SleipnirContext } from "@sleipnir/core";
import { assets, cors, hsts, installSleipnirErrorReporting, Sleipnir, VERSION } from "@sleipnir/core";
import { mountMcp } from "@sleipnir/core/mcp";
import { compress } from "hono/compress";
import { secureHeaders } from "hono/secure-headers";
import { EventPage } from "../pages/EventPage.tsx";
import { Index } from "../pages/Index.tsx";
import { eventsApi } from "./api/events.ts";
import { createEventmateMcpServer } from "./mcp.ts";

export default function App(basePath?: string, developMode: boolean = false) {
  console.log(
    `Starting Eventmate with basePath: ${basePath ?? "none"} as ${developMode ? "development" : "production"} mode`,
  );

  const app = new Sleipnir().basePath(basePath ?? "");
  installSleipnirErrorReporting(app, "eventmate");

  app.use("*", hsts());
  app.use("*", compress());
  app.use("*", cors());
  app.use(
    "*",
    secureHeaders({
      xFrameOptions: false,
      crossOriginResourcePolicy: false,
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:"],
        fontSrc: ["'self'"],
        connectSrc: ["'self'", "*"],
        workerSrc: ["'self'"],
      },
    }),
  );

  const rootHandler = (c: SleipnirContext) =>
    c.html(
      <Index
        basePath={basePath}
        content={<EventPage />}
      />,
    );

  app.get("/", rootHandler);
  app.get("", rootHandler);

  app.get("/sw.js", async (_c: SleipnirContext) => {
    const swPath = `${import.meta.dirname}/../../static/sw.js`;
    const body = await Deno.readTextFile(swPath);
    return new Response(body, {
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-cache",
        "Service-Worker-Allowed": "./",
      },
    });
  });

  app.get("/manifest.json", async (_c: SleipnirContext) => {
    const manifestPath = `${import.meta.dirname}/../../static/manifest.json`;
    const body = await Deno.readTextFile(manifestPath);
    return new Response(body, {
      headers: {
        "Content-Type": "application/manifest+json; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  });

  app.route("/api", eventsApi);

  mountMcp(app, () => createEventmateMcpServer(), "/mcp", {
    title: "Eventmate MCP",
    description: "Zentrale Event-Inbox, System-Telemetrie & Web-Push für den Sleipnir Stack",
  });

  assets(app, basePath, VERSION, "./apps/eventmate", developMode);

  app.get("*", (c: SleipnirContext) => c.text("Not found", 404));

  return app;
}
