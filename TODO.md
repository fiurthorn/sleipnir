<!--
  @project Sleipnir Stack / Monorepo
  @authors Stefan & Sam (AI Peer)
  @collaboration Erarbeitet im gemeinschaftlichen Dialog.
  Architektur & Review: Stefan | Implementation & Synthese: Sam
-->

# Roadmap & Offene Punkte (TODO)

## 1. Chatmate: Kontext- & Historie-Architektur

- [ ] **Kontextfenster-Konfiguration:**
  - _Status quo:_ Feste Begrenzung auf die letzten 10 Nachrichten
    (`.slice(-10)`).
  - _Optionen:_
    - Standard auf 30–50 Nachrichten anheben (für Claude 3.5 Sonnet & GPT-4o
      kein Problem).
    - In den Einstellungen wählbar machen: _Kompakt (10)_, _Arbeitsmodus (30)_,
      _Vollständig (Alle Nachrichten des Chats)_.
- [ ] **System Prompt / Persona einstellbar:**
  - Konfigurierbarer System-Prompt (z. B. _„Senior Software Architect für
    Deno/TypeScript“_), der jedem Request als `role: "system"` vorangestellt
    wird.
  - Vordefinierte Presets (z. B. _Architekt_, _Code Reviewer_,
    _Kreativschreiber_, _Rezept-Berater_).
- [x] **Token-Schutz für multimodale Verläufe:**
  - Ältere Bilder im Verlauf belasten das Token-Budget und Payload-Größen.
  - _Umgesetzt:_ Nur das Bild des aktuellsten Turns wird als volles
    Base64-Payload übertragen. Ältere Bilder im Verlauf werden durch schlanke
    Referenzmarker ersetzt, bleiben aber im UI/LocalStorage voll erhalten.

---

## 2. Intermezzo: Neues Projekt `notemate` (Flatnotes-Alternative)

> **Vision:** Ein leichtgewichtiger, lokaler Notiz-Dienst nach dem Vorbild von
> _flatnotes_, aber mit **echter hierarchischer Dateiablage** (Verzeichnisbaum)
> und erstklassigem **Image-Paste** via Zwischenablage.

### Kernanforderungen:

- [x] **Hierarchische Ablage:**
  - Markdown-Dateien (`.md`) in echten verschachtelten Verzeichnissen auf dem
    Dateisystem (`./data/notes`).
  - Dateibaum-Navigation (Tree-View) in der Sidebar mit Ordner-Erstellung,
    Verschieben und Umbenennen.
- [x] **Image Paste (`Strg+V` / Drag-and-Drop):**
  - Bilder direkt aus der Zwischenablage in das Editor-Feld pasten.
  - Automatisches Speichern des Bildes im lokalen Asset-Ordner (`.attachments/`)
    und Einfügen der Markdown-Syntax: `![Bild](/attachments/...)`.
- [x] **Editor & Vorschau:**
  - Schneller Markdown-Editor mit Split-Screen, Edit- und Preview-Modus.
  - Tastaturbedienbar (`Strg+S` zum Speichern).
- [x] **Volltextsuche & Quick-Switcher:**
  - Schnelle Suche über Titel, Pfade und Notizinhalte mit Snippets.
- [x] **Technologie-Stack:**
  - Sleipnir App (`apps/notemate`) basierend auf `@sleipnir/core`, Deno 2, Hono,
    Alpine.js und DaisyUI (Port 3003, Befehl: `just dev-notemate`).
  - Keine relationale Monster-Datenbank nötig – die Filesystem-Struktur ist die
    Single Source of Truth.

---

## 3. Drittes Modul: `scanmate` (Mobile Document & Receipt Scanner)

> **Vision:** Mobile-First Web-Anwendung zur schnellen Erfassung von Dokumenten,
> Belegen, Quittungen und Rezepten direkt vom Smartphone im Tailscale-Netzwerk.
> Digitalisieren, zuschneiden, bündeln, per KI analysieren und als PDF mit
> JSON-Sidecar ablegen.

### Workflow & Kernfunktionen:

- [x] **Kamera & Bild-Erfassung (Mobile-First):**
  - Direkter Kamera-Zugriff über HTML5 Capture / MediaStream API.
  - Multi-Page-Modus: Mehrere Seiten nacheinander fotografieren.
- [x] **Perspektiv-Korrektur & Cropping:**
  - Manuelles und/oder automatisches Kantenerkennen und Entzerren (z. B. via
    Canvas / `jscanify` / `OpenCV`).
  - Drehen, Kontrastanpassung (Schwarz/Weiß-, Graustufen- oder Farb-Filter).
- [x] **PDF-Bündelung:**
  - Zusammenschluss der zugeschnittenen Seiten zu einer kompakten PDF-Datei (via
    `pdf-lib`).
- [x] **KI-Metadaten-Synthese (Vision LLM):**
  - Übergabe der Scans an ein multimodales Vision-Modell (OpenRouter / Venice /
    lokal).
  - Automatisches Extrahieren strukturierter Metadaten als JSON:
    - **Kategorie:** (z. B. _Rechnung_, _Quittung_, _Vertrag_, _Rezept_,
      _Brief_)
    - **Datum & Aussteller / Absender**
    - **Beträge / Posten** (bei Quittungen & Rechnungen)
    - **Tags / Stichwörter**
    - **Extrahierter OCR-Volltext & Kurz-Zusammenfassung**
- [x] **Sidecar-Ablage (Filesystem als Single Source of Truth):**
  - Ablage des Dokuments als `[YYYY-MM-DD]_[Titel].pdf`.
  - Sidecar-Datei `[YYYY-MM-DD]_[Titel].json` direkt daneben im Verzeichnis (`./data/documents`).
- [x] **Indizierung & Suche:**
  - Schnelle Suche und Filterung über die JSON-Metadaten, Absender, Tags und Volltexte im UI.

---

## 4. Suche & MCP-Optimierung (`MiniSearch`)

- [x] **Serverseitige `MiniSearch`-Integration (`notemate` & `scanmate`):**
  - Aktuelles `includes()`-Matching in `NoteStorage.searchNotes` und `scanmate_list_documents` durch einen gemeinsamen `MiniSearch`-Index ersetzen (Multi-Term-Suche, Fuzzy-/Prefix-Matching, BM25-Ranking & `limit` für kompakte MCP-Antworten).
  - **Index-Persistenz & Sync:** Event-basiertes, debounced Speichern nach Ablage/Änderung/Löschung (`.search-index.json`) plus `mtime`-Delta-Abgleich beim App-Start.
- [x] **NoteMate Web-UI Tag-Chips & Filter:**
  - YAML-Frontmatter-Tags in der UI als Chips anzeigen und in der Sidebar danach filtern können.
- [ ] **ScanMate Optionale Tesseract-Vorab-OCR (bei > N Seiten):**
  - Bei sehr langen Dokumenten optional Text per lokalem `tesseract` vorab extrahieren, um Vision-Tokens zu sparen (zusätzlich zur seitenweisen `page`-Abfrage in `scanmate_get_pending_images`).

---

## 5. Sicherheit, Authentifizierung & Auth-Server (Post-VPN)

> **Kontext:** Aktuell laufen alle Sleipnir-Dienste geschützt im lokalen Netz / VPN (Tailscale + ACLs). Sobald Dienste darüber hinaus exponiert werden, ist eine zentrale Auth-Schicht nötig.

- [ ] **Zentraler Auth-Server / Identity Provider (Optionen für privat):**
  - _Option A (Proxy-Ebene, geringster Aufwand):_ **Caddy / Traefik + `Tinyauth`** (minimalistisch, 1 Container) oder **`Authelia`** (Passkeys/WebAuthn, 2FA, OIDC) per `forward_auth`; interne Calls über `sleipnir-net` laufen am Proxy vorbei, `/mcp` und `/calendar.ics` über Bearer-Token-Regeln.
  - _Option B (Sleipnir-nativ, volle Kontrolle):_ Eigener schlanker **`authmate`** (Deno + Hono, Port `3001`) mit **Passkey (WebAuthn) / Passwort** → signiertes `HttpOnly`-Session-Cookie für Browser-UIs plus generierbare/widerrufbare **API-Bearer-Tokens** für MCP-Clients, `agentmate` und `scanmate`-Sessions.
  - _Option C (Passkey-only OIDC):_ **`Pocket ID`** (~20 MB Container) hinter OAuth2-Proxy/Caddy (für MCP-Clients zusätzlich statische Bearer-Tokens nötig).
  - _Bewusst ausgeschlossen:_ Keycloak (zu schwer für privat), Cloud-SaaS-Auth wie Auth0/Clerk.
- [ ] **Zentrale Auth-Middleware in `@sleipnir/core`:**
  - Einheitliche Prüfung von Session-Cookies (Browser-UI) und Bearer-Tokens (REST-API & `/mcp`-Endpunkte) inkl. `CORS_ORIGIN`-Restriktion statt Wildcard `*`.
- [ ] **DNS-Rebinding- & Host-Schutz für MCP:**
  - `Origin`-/`Host`-Header-Validierung in `mountMcp` (`packages/sleipnir/src/mcp.ts`).

---

## 6. Skaldmate: Optionale Erweiterungen

- [ ] **Session-lokale & Location-lokale Charaktere:**
  - _Session-lokale Charaktere (`sessionCharacters`):_ Figuren, die nur innerhalb einer `StorySession` existieren (z. B. als Basis für generierte Deuteragonisten/Antagonisten, ohne den globalen `characters/`-Ordner zu füllen; optional später per Button global speicherbar).
  - _Location-lokale Charaktere (`locationCharacters`):_ Figuren, die fest zu einem Ort gehören (z. B. Wirt, Wachmann, Nachbar), aber direkt am Ort statt im globalen Charakter-Pool gepflegt werden.
- [x] **Random Characters & Locations per Szenen-/Orts-Makro (`{{random_character:...}}`, `{{random_location:...}}`, `{{sl:...}}`):**
  - Erzeugt aus dem Szenen-/Orts-Kontext automatisch passende session-lokale Figuren (`sessionCharacters`) und zukünftige Orte (`sessionLocations`), inkl. geheimer `{{sl:...}}`/`{{gm:...}}`-Regieblöcke und Supertonic-V3-TTS-Anbindung mit WLAN-Prefetch.
- [ ] **Kapitel-System (Langzeit-Kontinuität gegen Drift, optional):**
  - _Variante A (Eingefrorene Kapitel in der Session):_ Statt `compressedSummary` immer wieder in 6 Sätzen zu überschreiben, abgeschlossene Abschnitte (manuell oder nach ~20–25 Nachrichten / Szenenwechsel) einmalig als festes Kapitel (Titel + 3–5 Sätze + Fakten) einfrieren.
  - _Variante B (Fortsetzungs-Session als nächstes Kapitel):_ Eine Session als Kapitel abschließen und eine neue Session (ggf. neuer Startort / Besetzung) mit automatisch übernommener Vorgeschichte, Spielleiter-Notizen und Charakter-Zuständen starten.
  - _Optional:_ Markdown-Export der abgeschlossenen Kapitel als lesbare Geschichte (oder Ablage nach NoteMate).

---

## 7. Projekt „Schattenbild“ (Polyphone 10-Minuten-Hörspiele & Deep-Lektorat-System)

> **Vision & Blueprint:** Detailliertes Konzept + 4-Phasen-Umsetzungsplan liegt in [`apps/schattenbild/KONZEPT.md`](apps/schattenbild/KONZEPT.md). Ich-Erzähler-Hörspiele (Protagonist trägt als Ich-Erzähler, Nebencharaktere mit eigenen Stimmen) mit echtem Lektorat, lokaler Synthese und Video-Loops für einen einheitlichen YouTube-Dachkanal.

- [ ] **Dach-Kanal & Serien-Struktur (ohne Zersplitterung auf dem Weg zu 1.000 Abos / 4.000 Std.):**
  - Einheitlicher Kanal (z. B. **Schattenbild** / **Nachtarchiv** / **Schattenfunk**) mit klaren Playlists/Serien:
    - **Akte Voss / Voss & Partner:** Film Noir & Sci-Fi-Detektiv-Fälle (zynischer Schnüffler + schlagfertige KI, eigenständige Marke ohne BR-/„Der letzte Detektiv“-Altlasten).
    - **Portal-Chroniken / Dark Fantasy:** Kompakte Weltenwechsel- und Fantasy-Kurzgeschichten (SFW).
- [ ] **Deep-System für Text-Entwicklung & Lektorat:**
  - Strukturierte 3-Akt-Skripte (~1.300–1.500 Wörter für 10–15 Min. Laufzeit: Hook → Zuspitzung/Dialoge → Pointe/Cliffhanger).
  - Mehrstufige Lektorat-Pipeline: Logikprüfung, Pacing, Entschlackung (keine aufgeblähten Reddit-Wiederholungen) und Optimierung auf **Vorlesbarkeit/Sprechfluss**.
- [ ] **Vorab-Audio-Pipeline (Polyphonie ohne Live-Pausen):**
  - Skript-Parser (`[Erzähler]`, `[Voss]`, ...), automatische Stimmenverteilung über lokalen CPU-TTS (**Supertonic V3** `F1`–`F5` / `M1`–`M5` oder Piper DE).
  - `ffmpeg`-Audio-Montage mit gezielten Atempausen (`0,3 s` / `0,6 s` / `1,2 s`) und optional dezenter Hintergrund-Atmo.
- [ ] **Video-Animation & Export (`ffmpeg`):**
  - Lizenzfreie Loop-Clips (Pexels/Pixabay) oder lokale „Ken Burns“-Kamerafahrten über generierte Szenenbilder mit sanften `xfade`-Blenden, optional Sprecher-/Untertitel-Leiste und YouTube-KI-Kennzeichnung.
- [ ] **Pilot-Episode:**
  - Eine erste 10-Minuten-Folge (z. B. _Akte Voss #01_ oder eine Portal-Geschichte) komplett durch die Pipeline rendern und mit Kopfhörern auf Aussprache & Tempo prüfen.

---

## 8. Infrastruktur: Native `systemd`-Dienste & Wildcard-Domain (`fiurthorn.de`)

- [x] **Mates von Podman-Containern auf native `systemd --user`-Dienste umstellen:**
  - Einheitliches Template (`~/.config/systemd/user/sleipnir-mate@.service`) direkt mit Host-Deno (`WorkingDirectory`, gemeinsames `.env` + `~/.config/sleipnir/<app>.env`, feste Ports `3002`–`3009`), statt pro App einen Container zu betreiben.
  - Tailscale-Services pro App entfernt zugunsten des zentralen Caddy Reverse Proxys (`proxy.service`).
- [x] **Wildcard-HTTPS & DNS auf `fiurthorn.de` umstellen:**
  - Wildcard-A-Record bei IONOS (`*.mate.fiurthorn.de`) eingerichtet.
  - User-`systemd`-Caddy (`proxy.service`) mit `xcaddy` + `github.com/caddy-dns/ionos` und `IONOS_API_TOKEN` zieht das Let's-Encrypt-Wildcard-Zertifikat per DNS-01 und reicht alle Mates per Subdomain (`chat`, `note`, `scan`, `agent`, `skald`, `schatten`, `event`, `home`) durch.

---

## 9. Mail-Integration (Markdown → HTML, Gmail-Drafts & IONOS)

- [ ] **Markdown-to-HTML Mail-Renderer (Multipart MIME):**
  - E-Mails in Markdown verfassen und mit `marked` + Inline-CSS als saubere `multipart/alternative`-MIME-Nachricht (`text/plain` + `text/html`) rendern.
- [ ] **Gmail-Entwürfe & Versand in `agentmate`:**
  - Vorhandenen `gmail.modify`-Scope nutzen (`POST /gmail/v1/users/me/drafts` für Entwürfe bzw. `.../send` optional), ohne neue Secrets oder zusätzliche OAuth-Scopes.
- [ ] **IONOS-Postfach (`stefan@fiurthorn.de`) ohne lokale Mail-Datenhaltung:**
  - Zustandsloser IMAP/SMTP-Adapter (`imap.ionos.de:993` + `smtp.ionos.de:465/587`, Credentials nur in `.env`) zum Live-Lesen, Entwürfe ablegen (`IMAP APPEND`) und Senden — wahlweise in `agentmate` oder als eigener `mailmate`.
- [ ] **MCP-Parität (Gesetz ⑥):**
  - Mail-Funktionen (`mail_draft`, `mail_send`, `mail_list`, `mail_read`) direkt als MCP-Tools für `agentmate` bereitstellen.
