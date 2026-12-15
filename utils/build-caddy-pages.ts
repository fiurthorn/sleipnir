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
  :root,
  [data-theme="corvus"] {
    color-scheme: light;
    --bg: #ffffff;
    --surface: #e5e9f0;
    --surface-hover: #d8dee9;
    --border: #d8dee9;
    --text: #1e242b;
    --muted: #4c566a;
    --accent: #c85a32;
    --ok: #3f6d31;
    --warn: #c85a32;
    --vlc: #d96b43;
    --vlc-text: #fff9f3;
    --nav-bg: rgba(229, 233, 240, 0.96);
    --nav-text: rgba(30, 36, 43, 0.78);
    --nav-primary: #c85a32;
    --nav-primary-text: #fff9f3;
  }
  [data-theme="corvus-dark"] {
    color-scheme: dark;
    --bg: #1e242b;
    --surface: #252c35;
    --surface-hover: #2f3844;
    --border: #3b4252;
    --text: #f5e6d3;
    --muted: #d8dee9;
    --accent: #e69a73;
    --ok: #a3be8c;
    --warn: #ebcb8b;
    --vlc: #d96b43;
    --vlc-text: #1e242b;
    --nav-bg: rgba(30, 36, 43, 0.96);
    --nav-text: rgba(245, 230, 211, 0.8);
    --nav-primary: #d96b43;
    --nav-primary-text: #f5e6d3;
  }
  nav[aria-label="Sleipnir Apps"] {
    width: 100%;
    background: var(--nav-bg);
    border-bottom: 1px solid var(--border);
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
    color: var(--text);
    opacity: 0.65;
    padding-right: 0.5rem;
    margin-right: 0.25rem;
    border-right: 1px solid var(--border);
    white-space: nowrap;
    user-select: none;
  }
  nav[aria-label="Sleipnir Apps"] a[data-mate-sub],
  nav[aria-label="Sleipnir Apps"] a[data-mate-root-path],
  nav[aria-label="Sleipnir Apps"] button[data-theme-toggle] {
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
    color: var(--nav-text);
    background: transparent;
    border: 1px solid transparent;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease;
  }
  nav[aria-label="Sleipnir Apps"] button[data-theme-toggle] {
    border-color: var(--border);
    flex-shrink: 0;
  }
  nav[aria-label="Sleipnir Apps"] a:hover,
  nav[aria-label="Sleipnir Apps"] button[data-theme-toggle]:hover {
    background: var(--surface-hover);
    color: var(--text);
  }
  nav[aria-label="Sleipnir Apps"] a[aria-current="page"] {
    background: var(--nav-primary);
    color: var(--nav-primary-text);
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
  var mode = "light";
  try {
    var saved = localStorage.getItem("sleipnir_theme");
    if (saved === "dark" || saved === "corvus-dark") {
      mode = "dark";
    } else if (saved === "light" || saved === "corvus") {
      mode = "light";
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      mode = "dark";
    }
  } catch (_) {}

  function applyTheme(nextMode) {
    mode = nextMode;
    document.documentElement.setAttribute("data-theme", mode === "dark" ? "corvus-dark" : "corvus");
    try { localStorage.setItem("sleipnir_theme", mode); } catch (_) {}
    var btn = document.querySelector("button[data-theme-toggle]");
    if (btn) {
      btn.textContent = mode === "dark" ? "☀️ Hell" : "🌙 Dunkel";
      btn.setAttribute("aria-label", mode === "dark" ? "Zu Light-Mode wechseln" : "Zu Dark-Mode wechseln");
    }
  }

  var nav = document.querySelector('nav[aria-label="Sleipnir Apps"]');
  if (nav) {
    var toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.setAttribute("data-theme-toggle", "");
    toggleBtn.addEventListener("click", function () {
      applyTheme(mode === "dark" ? "light" : "dark");
    });
    nav.appendChild(toggleBtn);
  }
  applyTheme(mode);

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
