# Sleipnir Stack 🐎

Ein modulares Monorepo für lokale, dateibasierte Produktivitäts-, Smart-Home- und Kreativ-Tools auf Basis von **Deno 2**, **Hono** (Server-Side JSX), **Alpine.js (CSP)**, **DaisyUI / Tailwind CSS** und **Model Context Protocol (MCP)**.

Das Projekt folgt konsequent dem **Filesystem-as-Single-Source-of-Truth**-Prinzip: keine schwere Datenbank, alle Assets lokal gebündelt (kein Laufzeit-CDN) und alle Dienste bereit für Reverse-Proxies (`BASE_PATH`) sowie den Betrieb via `systemd`-User-Services (`sleipnir-mate@*`) oder `just`.

Ein zweites Kernprinzip ist die **tief eingewobene MCP-Integration**: Produktivitäts-Apps (`notemate`, `scanmate`, `eventmate`, `homemate`) stellen ihre Domänenlogik nativ über **Streamable-HTTP-MCP (`/mcp`)** bereit. Sowohl externe KI-Clients als auch `agentmate` greifen darüber direkt auf denselben Werkzeugkasten zu – ohne doppelte Business-Logik.

> [!NOTE]
> Das übergreifende **Personal-Cloud-Gesamtkonzept** (Zusammenspiel von **Sleipnir** & **Hermes**, Auth-Planung, Radicale-Integration, SFTP-Hotfolder und segmentierter `agentmate`-Suche) ist in [`doc/PERSONAL_CLOUD_KONZEPT.md`](doc/PERSONAL_CLOUD_KONZEPT.md) dokumentiert.

> [!IMPORTANT]
> **Sicherheitshinweis für den Betrieb (Self-Hosting):**
> Alle Dienste in diesem Stack sind für den Betrieb in einem **privaten Netzwerk (z. B. via Tailscale)** oder hinter einem **Reverse-Proxy mit vorgelagerter Authentifizierung** ausgelegt. Die Apps bringen bewusst **keine eigene Benutzer-Authentifizierung** mit (abgesehen vom optionalen NSFW-Pin-Gate in `notemate`) und sollten **nicht ungeschützt direkt aus dem öffentlichen Internet erreichbar** gemacht werden. API-Keys und Zugangsdaten gehören ausschließlich in lokale `.env`-Dateien (durch `.gitignore` ausgeschlossen).

---

## 🏗 Gesamtarchitektur

```mermaid
flowchart TB
    subgraph Clients["Browser & KI-Agenten"]
        UI["Web-UI (Alpine.js CSP + DaisyUI)"]
        Agent["Externer MCP-Client"]
    end

    subgraph Productivity["Produktivität & Alltag (Deno 2 + Hono)"]
        NM["notemate :3003\nNotizen, Mail, Kanban & /mcp"]
        SM["scanmate :3004\nScanner, PDF-Sidecars & /mcp"]
        AM["agentmate :3005\nKI-Assistent & Cron-Triage"]
        EM["eventmate :3008\nEvents, Telemetrie, Push & /mcp"]
        HM["homemate :3009\nZigbee, Matter, Influx & /mcp"]
    end

    subgraph Creative["Kreativ & RPG (strikt getrennt)"]
        SK["skaldmate :3006\nRPG-Werkstatt, Sessions & TTS"]
        SB["schattenbild :3007\nMedien- & Bild-Studio"]
    end

    subgraph Core["packages/sleipnir (@sleipnir/core)"]
        Router["Sleipnir Router, BASE_PATH, HSTS, CORS, CSP"]
        Assets["Static Assets, ETag-Cache & @sleipnir/client"]
        Search["PersistentSearchIndex (MiniSearch + mtime-Sync)"]
        MCP["MCP Streamable-HTTP Mount (/mcp)"]
    end

    subgraph Storage["Filesystem (./data)"]
        Notes["./data/notes\n(.md, .attachments/, .search-index.json)"]
        Docs["./data/documents\n(.pdf, .json-Sidecars, Pending-Queue)"]
        Events["./data/events\n(Event-Queue & Telemetrie)"]
    end

    UI --> NM & SM & AM & EM & HM & SK & SB
    Agent -->|MCP Streamable HTTP| NM & SM & EM & HM
    AM -->|MCP Client / HTTP| NM & SM & EM & HM
    NM & SM & AM & EM & HM & SK & SB --> Core
    NM --> Notes
    SM --> Docs
    EM --> Events
```

> [!NOTE]
> **Strikte Domänen-Trennung:** Produktivität/Alltag (`notemate`, `scanmate`, `agentmate`, `eventmate`, `homemate`) und Kreativ/RPG (`skaldmate`, `schattenbild`) sind organisatorisch und technisch getrennt. `agentmate` verbindet sich ausschließlich mit den Produktivitäts-MCPs.

---

## 🧩 Die Apps im Monorepo

### Produktivität & Alltag

1. **`notemate`** (`apps/notemate`, Port `3003`)
   - **Markdown-Notizen & Rezepte:** Hierarchischer Dateibaum (`./data/notes`), YAML-Frontmatter-Tags, Portionsskalierung, `Strg+V`-Bild-Paste (`.attachments/`), Edit-/Split-/Preview-Modus, Kanban-Boards, Collections, Kalender und TTS.
   - **Mail-Client (`/mail`):** IONOS (IMAP/SMTP) & Gmail (OAuth2), Markdown-Mail-Compose mit Zeilennummern, Live-Papiervorschau, Mermaid-Diagramm-Rendering, Bild-Paste und integriertem KI-Compose-Chat (Websuche + MCP-Zugriff).
   - **MCP (`/mcp`):** Stellt Notizen-, Tag-, Kanban- und Collection-Tools bereit.

2. **`scanmate`** (`apps/scanmate`, Port `3004`)
   - **Drei UI-Modi:** `/` (`Scan.tsx` – Kamera/Upload, Perspektiv-Korrektur, Filter, PDF-Export mit einheitlicher Seitengröße via `pdf-lib`, optionale Vision-KI), `/mini` (`MiniScan.tsx` – schnelle Agent-Inbox) und `/scan/:token` (`SessionScan.tsx` – zeitlich begrenzte QR-/Link-Scan-Session).
   - **Speicher & MCP (`/mcp`):** Verwaltet Pending-Queue, Ordner und archivierte Paare aus `[YYYY-MM-DD]_[Titel].pdf` + `[YYYY-MM-DD]_[Titel].json` inkl. `MiniSearch`-Index.

3. **`agentmate`** (`apps/agentmate`, Port `3005`)
   - **Automatische Beleg-Triage (`Deno.cron`):** Holt offene Scans per MCP von `scanmate`, analysiert sie per Vision-KI und legt sie im Archiv ab (`reviewed: false` → in `scanmate` unter _„Zu prüfen“_ abhakbar).
   - **Assistent (MCP-Chat):** Verbindet sich per Streamable-HTTP-MCP mit `notemate`, `scanmate`, `eventmate` und `homemate`.

4. **`eventmate`** (`apps/eventmate`, Port `3008`)
   - Zentrale Event-Queue mit Severity-Stufen (inkl. reiner Listen-Info und Info mit Push), System-Telemetrie, Disk-Health-Checks (`smartctl`), Push-Benachrichtigungen und `/mcp`.

5. **`homemate`** (`apps/homemate`, Port `3009`)
   - Smart-Home-Steuerung für Zigbee2MQTT und Matter inkl. InfluxDB-Verlaufsdiagrammen, Automationsregeln und `/mcp`.

### Kreativ & RPG

6. **`skaldmate`** (`apps/skaldmate`, Port `3006`)
   - Kreativ- und RPG-Werkstatt für Szenen, Charaktere, Orte, Spielleiter, Sessions, Makros, TTS-Wiedergabe und freien KI-Chat (siehe [`apps/skaldmate/SPIELANLEITUNG.md`](apps/skaldmate/SPIELANLEITUNG.md)).

7. **`schattenbild`** (`apps/schattenbild`, Port `3007`)
   - Lokales Medien- und Bild-Studio (siehe [`apps/schattenbild/KONZEPT.md`](apps/schattenbild/KONZEPT.md)).

---

## 🛠 Gemeinsamer Core (`packages/sleipnir` & `packages/sleipnir-theme`)

Alle Apps teilen sich `@sleipnir/core` und `@sleipnir/theme`:

- **`sleipnir.ts` & Middleware:** `Sleipnir`-Router (Hono-Wrapper mit `BASE_PATH`), `hsts.ts`, `cors.ts`, `csp.ts`, `assets.ts` (ETag & Cache-Control).
- **`search.ts`:** `PersistentSearchIndex` auf Basis von `MiniSearch` mit `.search-index.json`-Persistenz und `mtime`-Delta-Sync beim Start.
- **`mcp.ts`:** `mountMcp()` stellt pro App einen Streamable-HTTP-MCP-Endpunkt unter `/mcp` sowie eine HTML-Übersichtsseite bereit.
- **`client/` (`@sleipnir/client`) & `components/`:** Gemeinsame TypeScript-Client-Module (per `esbuild` in die App-Bundles `static/client.js` etc. kompiliert) für Theme-Persistenz (`ThemeToggle`), Toast-Alerts (`Alerts`), `ModelSelect` und `MateSwitcher`.

---

## 🚀 Start & Entwicklung

### Lokal mit Deno / Just

```bash
# Einzelne Apps im Watch-Modus starten
deno task dev:notemate
deno task dev:scanmate
deno task dev:agentmate
deno task dev:eventmate
deno task dev:homemate
deno task dev:skaldmate
deno task dev:schattenbild

# Oder via Just-Submodule
just notemate serve
just scanmate serve

# Client-JS & CSS bauen
just build-client
just build-css

# Qualitäts-Checks & Tests (laufen auch im Pre-Commit-Hook)
just fmt
just check
just lint
just test
```

### Dauerbetrieb (systemd User Services)

Im Produktivbetrieb laufen die Apps über die systemd-Unit-Vorlage `sleipnir-mate@<app>` (z. B. `systemctl --user restart sleipnir-mate@notemate`).

---

_Architektur & Review: Stefan | Implementation & Synthese: Sam (AI Peer)_
_Erarbeitet im gemeinschaftlichen Dialog._
