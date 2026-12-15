/**
 * @project Sleipnir Stack / Hermes Caddy Pages Builder
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MateSwitcher } from "../packages/sleipnir/src/components/MateSwitcher.tsx";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = join(SCRIPT_DIR, "caddy-pages");
const DEFAULT_OUT_DIR = "/home/fiurthorn/hermes/caddy";

const NAV_STYLE = `<style id="sleipnir-nav-style">
  nav[aria-label="Sleipnir Apps"] {
    width: 100%;
    background: rgba(46, 52, 64, 0.96);
    border-bottom: 1px solid #4c566a;
    padding: 0.35rem 1rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    overflow-x: auto;
  }
  nav[aria-label="Sleipnir Apps"] > div {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    flex-wrap: nowrap;
  }
  nav[aria-label="Sleipnir Apps"] span.hidden {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    opacity: 0.6;
    padding-right: 0.5rem;
    margin-right: 0.25rem;
    border-right: 1px solid #4c566a;
    white-space: nowrap;
    user-select: none;
  }
  nav[aria-label="Sleipnir Apps"] a[data-mate-sub],
  nav[aria-label="Sleipnir Apps"] a[data-mate-root-path] {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.25rem 0.55rem;
    border-radius: 0.5rem;
    font-size: 0.78rem;
    font-weight: 500;
    line-height: 1.25;
    text-decoration: none;
    white-space: nowrap;
    color: rgba(236, 239, 244, 0.8);
    transition: background-color 0.15s ease, color 0.15s ease;
  }
  nav[aria-label="Sleipnir Apps"] a:hover {
    background: #434c5e;
    color: #eceff4;
  }
  nav[aria-label="Sleipnir Apps"] a[aria-current="page"] {
    background: #5e81ac;
    color: #eceff4;
    font-weight: 700;
  }
  nav[aria-label="Sleipnir Apps"] .sm\\:hidden { display: none; }
  @media (max-width: 640px) {
    nav[aria-label="Sleipnir Apps"] span.hidden { display: none; }
    nav[aria-label="Sleipnir Apps"] .sm\\:hidden { display: inline; }
    nav[aria-label="Sleipnir Apps"] .hidden.sm\\:inline { display: none; }
  }
</style>`;

const NAV_SCRIPT = `<script>
(function () {
  var nav = document.querySelector('nav[aria-label="Sleipnir Apps"]');
  if (!nav) return;
  var loc = window.location;
  var protocol = loc.protocol;
  var hostname = loc.hostname;
  var port = loc.port;
  var hasSubdomainHost = hostname.indexOf(".") !== -1 && !port && !/^\\d+\\.\\d+\\.\\d+\\.\\d+$/.test(hostname);
  var isMateHost = hostname === "mate.fiurthorn.de" || hostname.endsWith(".mate.fiurthorn.de");
  var restHost = isMateHost
    ? ".mate.fiurthorn.de"
    : (hasSubdomainHost ? hostname.slice(hostname.indexOf(".")) : "");

  nav.querySelectorAll("a[data-mate-sub]").forEach(function (link) {
    var sub = link.getAttribute("data-mate-sub");
    var targetPort = link.getAttribute("data-mate-port");
    var pathSuffix = link.getAttribute("data-mate-path") || "";
    if (!sub || !targetPort) return;
    if (isMateHost) {
      link.href = protocol + "//" + sub + ".mate.fiurthorn.de/" + pathSuffix;
    } else if (hasSubdomainHost && hostname !== "midgard.corvus-phrygian.ts.net" && hostname !== "midgard.fritz.box") {
      link.href = protocol + "//" + sub + restHost + "/" + pathSuffix;
    } else {
      link.href = protocol + "//" + hostname + ":" + targetPort + "/" + pathSuffix;
    }
  });

  nav.querySelectorAll("a[data-mate-root-path]").forEach(function (link) {
    var rootPath = link.getAttribute("data-mate-root-path") || "";
    if (hostname.endsWith(".mate.fiurthorn.de")) {
      link.href = protocol + "//mate.fiurthorn.de/" + rootPath;
    } else if (
      hostname === "mate.fiurthorn.de" ||
      hostname === "midgard.corvus-phrygian.ts.net" ||
      hostname === "midgard.fritz.box" ||
      hostname === "midgard"
    ) {
      link.href = protocol + "//" + hostname + "/" + rootPath;
    } else {
      link.href = "https://mate.fiurthorn.de/" + rootPath;
    }
  });
})();
</script>`;

async function buildCaddyPages(): Promise<void> {
  const outDir = Deno.env.get("HERMES_CADDY_DIR")?.trim() || DEFAULT_OUT_DIR;
  const rendered = await MateSwitcher({ current: "data" });
  const navHtml = String(rendered);

  for (const fileName of ["data-index.html", "browse.html", "tv-index.html"]) {
    const template = await Deno.readTextFile(join(TEMPLATE_DIR, fileName));
    const output = template
      .replace("<!-- SLEIPNIR_HEAD -->", NAV_STYLE)
      .replace("<!-- SLEIPNIR_MATE_SWITCHER -->", `${navHtml}\n${NAV_SCRIPT}`);
    await Deno.writeTextFile(join(outDir, fileName), output);
    console.log(`Built ${join(outDir, fileName)}`);
  }
}

if (import.meta.main) {
  await buildCaddyPages();
}
