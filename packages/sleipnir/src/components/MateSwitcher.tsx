/**
 * @project Sleipnir Stack / Components
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { HtmlEscapedString } from "hono/utils/html";

export type MateAppId = "notes" | "mail" | "scan" | "agent" | "skald" | "schatten" | "event" | "home" | "data";

interface MateEntry {
  id: MateAppId;
  name: string;
  shortName: string;
  icon: string;
  subdomain: string;
  port: number;
  pathSuffix?: string;
}

const MATES: MateEntry[] = [
  { id: "notes", name: "Notemate", shortName: "Notes", icon: "📝", subdomain: "notes", port: 3003 },
  { id: "scan", name: "Scanmate", shortName: "Scan", icon: "📷", subdomain: "scan", port: 3004 },
  { id: "agent", name: "Agentmate", shortName: "Agent", icon: "🤖", subdomain: "agent", port: 3005 },
  { id: "skald", name: "Skaldmate", shortName: "Skald", icon: "🎭", subdomain: "skald", port: 3006 },
  { id: "schatten", name: "Schattenbild", shortName: "Schatten", icon: "🎙", subdomain: "schatten", port: 3007 },
  { id: "event", name: "Eventmate", shortName: "Events", icon: "📡", subdomain: "event", port: 3008 },
  { id: "home", name: "Homemate", shortName: "Home", icon: "🏠", subdomain: "home", port: 3009 },
];

export const MateSwitcher = (props: {
  current?: MateAppId;
}): HtmlEscapedString | Promise<HtmlEscapedString> => {
  return (
    <nav
      x-data="mateSwitcher"
      data-headroom="mobile"
      aria-label="Sleipnir Apps"
      class="w-full shrink-0 bg-base-200/95 border-b border-base-content/10 px-2 sm:px-4 py-1 flex items-center justify-between gap-2 z-30 overflow-x-auto"
    >
      <div class="flex items-center gap-1 sm:gap-1.5">
        <span class="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-wider opacity-50 pr-2 mr-1 border-r border-base-content/15 select-none">
          🐎 Sleipnir
        </span>
        {MATES.map((m) => {
          const isCurrent = props.current === m.id;
          return (
            <a
              href={`http://localhost:${m.port}/${m.pathSuffix ?? ""}`}
              data-mate-sub={m.subdomain}
              data-mate-port={String(m.port)}
              data-mate-path={m.pathSuffix ?? ""}
              class={`btn btn-sm sm:btn-xs rounded-lg gap-1 sm:gap-1.5 px-2 font-medium whitespace-nowrap ${
                isCurrent ? "btn-primary font-bold shadow-xs" : "btn-ghost text-base-content/75 hover:text-base-content"
              }`}
              aria-current={isCurrent ? "page" : undefined}
            >
              <span>{m.icon}</span>
              <span class="sm:hidden">{m.shortName}</span>
              <span class="hidden sm:inline">{m.name}</span>
            </a>
          );
        })}
        <a
          href="https://mate.fiurthorn.de/data/"
          data-mate-root-path="data/"
          class={`btn btn-sm sm:btn-xs rounded-lg gap-1 sm:gap-1.5 px-2 font-medium whitespace-nowrap ${
            props.current === "data" ? "btn-primary font-bold shadow-xs" : "btn-ghost text-base-content/75 hover:text-base-content"
          }`}
          aria-current={props.current === "data" ? "page" : undefined}
        >
          <span>📂</span>
          <span class="sm:hidden">Daten</span>
          <span class="hidden sm:inline">Daten</span>
        </a>
      </div>
    </nav>
  );
};
