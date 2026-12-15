/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { AlertZone, LoadingOverlay, LOGO, proxyRedirect, themeInit } from "@sleipnir/core";
import type { Child } from "hono/jsx";

const ASSET_BUSTER = Date.now();

interface PageProps {
  title?: string;
  basePath?: string;
  content: Child;
}

export const Index = ({
  title = "Schattenbild | Hörspiel-Studio",
  basePath = "",
  content,
}: PageProps) => {
  return (
    <html data-theme="corvus" lang="de">
      <head>
        <base href={basePath || "."} />
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, interactive-widget=resizes-content" />
        <link rel="icon" type="image/svg+xml" href={LOGO} />
        <link href={`./static/styles.css?v=${ASSET_BUSTER}`} rel="stylesheet" />

        <script defer src="./static/vendor/alpine-persist.min.js"></script>
        <script defer src={`./static/client.js?v=${ASSET_BUSTER}`}></script>
        <script defer src={`./static/vendor/alpine.min.js?v=${ASSET_BUSTER}`}></script>

        <script
          dangerouslySetInnerHTML={{
            __html: `(${proxyRedirect})();(${themeInit})();`,
          }}
        />
        <title>{title}</title>
      </head>

      <body class="bg-base-300 text-base-content min-h-dvh flex flex-col relative antialiased">
        <div class="flex-1 flex flex-col min-h-0 h-dvh overflow-hidden">
          {content}
        </div>
        <LoadingOverlay />
        <AlertZone />
      </body>
    </html>
  );
};
