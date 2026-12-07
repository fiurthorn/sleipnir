/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { SleipnirContext } from "@sleipnir/core";
import { assets, cors, hsts, installSleipnirErrorReporting, Sleipnir, VERSION } from "@sleipnir/core";
import { compress } from "hono/compress";
import { secureHeaders } from "hono/secure-headers";
import { Index } from "../pages/Index.tsx";
import { StudioPage } from "../pages/StudioPage.tsx";
import { studioApi } from "./api/studio.ts";

export default function App(basePath?: string, developMode: boolean = false) {
  console.log(
    `Starting Schattenbild with basePath: ${basePath ?? "none"} as ${developMode ? "development" : "production"} mode`,
  );

  const app = new Sleipnir().basePath(basePath ?? "");
  installSleipnirErrorReporting(app, "schattenbild");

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
      },
    }),
  );

  const rootHandler = (c: SleipnirContext) =>
    c.html(
      <Index
        basePath={basePath}
        content={<StudioPage />}
      />,
    );

  app.get("/", rootHandler);
  app.get("", rootHandler);

  app.route("/api", studioApi);

  app.get("/health", (c: SleipnirContext) =>
    c.json({
      status: "ok",
      app: "schattenbild",
      version: VERSION,
    }));

  assets(app, basePath, VERSION, "./apps/schattenbild", developMode);
  return app;
}
