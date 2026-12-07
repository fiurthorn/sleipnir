/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SleipnirContext } from "@sleipnir/core";
import { assets, cors, hsts, installSleipnirErrorReporting, Sleipnir, VERSION } from "@sleipnir/core";
import { mountMcp } from "@sleipnir/core/mcp";
import { compress } from "hono/compress";
import { secureHeaders } from "hono/secure-headers";
import { HomePage } from "../pages/HomePage.tsx";
import { Index } from "../pages/Index.tsx";
import { homeApi } from "./api/home.ts";
import { createHomemateMcpServer } from "./mcp.ts";

export default function App(basePath?: string, developMode: boolean = false) {
  console.log(
    `Starting Homemate with basePath: ${basePath ?? "none"} as ${developMode ? "development" : "production"} mode`,
  );

  const app = new Sleipnir().basePath(basePath ?? "");
  installSleipnirErrorReporting(app, "homemate");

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
        content={<HomePage />}
      />,
    );

  app.get("/", rootHandler);
  app.get("", rootHandler);

  app.route("/api", homeApi);

  mountMcp(app, () => createHomemateMcpServer(), "/mcp", {
    title: "Homemate MCP",
    description: "Zigbee-Gateway (SLZB-06U), Sensor-Telemetrie & Gerätesteuerung im Sleipnir Stack",
  });

  assets(app, basePath, VERSION, "./apps/homemate", developMode);

  app.get("*", (c: SleipnirContext) => c.text("Not found", 404));

  return app;
}
