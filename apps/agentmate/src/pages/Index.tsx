/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { AlertZone, LoadingOverlay, LOGO, proxyRedirect, themeInit } from "@sleipnir/core";
import type { Child } from "hono/jsx";

interface PageProps {
  title?: string;
  basePath?: string;
  content: Child;
}

export const Index = ({
  title = "Agentmate | OpenRouter & MCP Agent",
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
        <link href="./static/styles.css" rel="stylesheet" />
        <link href="./static/vendor/nord.min.css" rel="stylesheet" />

        <script defer src="./static/vendor/alpine-persist.min.js"></script>
        <script defer src="./static/vendor/marked.min.js"></script>
        <script defer src="./static/vendor/highlight.min.js"></script>
        <script defer src="./static/client.js"></script>
        <script defer src="./static/vendor/alpine.min.js"></script>
        <script async defer src="https://accounts.google.com/gsi/client"></script>

        <script
          dangerouslySetInnerHTML={{
            __html: `(${proxyRedirect})();(${themeInit})();`,
          }}
        />
        <title>{title}</title>
      </head>

      <body class="bg-base-300 text-base-content min-h-dvh flex flex-col relative antialiased">
        <LoadingOverlay />
        <AlertZone />
        {content}
      </body>
    </html>
  );
};
