<!--
  @project Sleipnir Stack / Schattenbild
  @authors Stefan & Sam (AI Peer)
  @collaboration Erarbeitet im gemeinschaftlichen Dialog.
  Architektur & Review: Stefan | Implementation & Synthese: Sam
-->

# Projekt „Schattenbild“ – Konzept & Umsetzungsplan

## 1. Vision & Erzählstil

- **Format:** Straffe **10–15-Minuten-Hörspiele** (~1.300–1.500 Wörter) für einen einheitlichen YouTube-Dachkanal mit klaren Serien-Playlists (_Akte Voss / Voss & Partner_, _Portal-Chroniken_, aufbereitete Vorlagen).
- **Ich-Erzähler-Hörspiel (Protagonist + Nebencharaktere):**
  - Der **Protagonist** (z. B. `[Voss]`) ist gleichzeitig der **Ich-Erzähler**. Er trägt Handlung, Beschreibung, innere Monologe und Übergänge (_„Dann fragte ich meine Schwester…“_).
  - **Nebencharaktere** (`[Lumen]`, `[Schwester]`, …) übernehmen ihre wörtliche Rede direkt in ihren eigenen Stimmen.
  - Ein separater `[Erzähler]` bleibt optional für unpersönliche Rahmenansagen möglich, ist aber nicht Pflicht.
- **Qualitätsanspruch:** Kein unlektoriertes Fließband, saubere deutsche Aussprache über ein globales Lexikon, ruhige Serien-Video-Loops und exakte Untertitel.

---

## 2. Episoden-Format (Markdown + YAML-Frontmatter)

Jede Folge liegt als einzelne `.md`-Datei in `./data/episodes/`:

```markdown
---
titel: "Akte Voss #01 – Das stumme Relais"
serie: "Akte Voss"
status: "entwurf" # entwurf | lektorat | audio-check | fertig
ziel_dauer_min: 12
atmo_audio: "rain_night_loop.wav"
video_loops:
  - "noir_rain_window.mp4"
  - "noir_neon_alley.mp4"
  - "noir_office_smoke.mp4"
figuren:
  Voss:
    rolle: "protagonist"
    stimme: "M2"
    pitch: -0.4
    tempo: 0.98
    ton: "trocken, lakonisch, zynisch (Ich-Erzähler)"
  Lumen:
    rolle: "nebenfigur"
    stimme: "F2"
    pitch: 0.2
    tempo: 1.02
    ton: "schlagfertig, präzise, leicht ironisch"
  Schwester:
    rolle: "nebenfigur"
    stimme: "F3"
    pitch: 0.0
    tempo: 1.0
    ton: "direkt, unterkühlt, bestimmend"
plot:
  akt_1_hook:
    ort: "Sektor 4, verregnete Seitenstraße"
    inhalt: "Ich finde einen toten Kurier samt verschlüsseltem Relais; das Sperrschild vor dem Haus wurde absichtlich umgefahren."
  akt_2_zuspitzung:
    ort: "Mein Büro & Datenarchiv"
    inhalt: "Lumen knackt die äußere Schicht. Die Spur führt zur Schwester des Kuriers – ein scharfer Dialog deckt auf, dass das Relais gezielt platziert wurde."
  akt_3_pointe:
    ort: "Mein Büro, spät nachts"
    inhalt: "Der Kern des Relais ist kein Hilferuf, sondern eine Köder-Signatur für Lumen selbst. Jemand weiß, dass ich mit einer freien KI arbeite."
---

[Szene: Regen in Sektor 4, 02:14 Uhr]

[Voss]
Der Regen in Sektor 4 fiel nicht, er schmierte sich wie kaltes Öl über die Leuchtreklamen. [0.4s] Unten am Ende der Sackgasse lag der Kurier neben seinem ausgebrannten Gleiter. Das gelbe Sperrschild am Eingang war frisch {umfahren|um-fahren} worden – Metall auf Metall, kein Bremsweg. [0.6s] Ich schlug den Kragen hoch, hob das kleine schwarze Relais auf und funkte ins Büro: Keine Papiere, keine Marken. Nur Altmetall aus dem letzten Jahrzehnt. [0.3s] Was sagt dein Bauchgefühl, Lumen?

[Lumen]
Ich habe keinen Bauch, Voss. Aber meine Heuristik sagt, dass niemand für ein leeres Relais einen Gleiter in eine Wand setzt. [0.4s] Gib mir zwanzig Sekunden am Terminal.

[Voss]
Zwei Stunden später saß die Schwester des Kuriers am anderen Ende meines Schreibtischs. Sie rührte ihren Kaffee nicht an. [0.3s] Dann fragte ich sie, warum ihr Bruder den Auftrag überhaupt angenommen hatte.

[Schwester]
Wenn du glaubst, mein Bruder hätte das Ding freiwillig transportiert, kennst du ihn schlecht. Er wollte die Daten gestern Abend nur noch schnell {wegkopieren|weck-kopieren} und verschwinden.

[Voss]
Dann hat er den falschen Zeitpunkt erwischt. [0.6s] Als die Tür hinter ihr ins Schloss fiel, flackerte mein Monitor auf – und Lumen schwieg zum ersten Mal an diesem Abend. [1.2s]
```

---

## 3. Architektur im Sleipnir-Monorepo (`apps/schattenbild`, Port `3007`)

- **Backend (Deno + Hono + `@sleipnir/core`):**
  - `services/storage.ts`: Episoden (`.md`), globales Aussprache-Lexikon (`data/lexicon.yaml`), Serien-Loops & Atmo-Dateien.
  - `services/parser.ts`: Zerlegt das Skript in Segmente (`speaker`, `ttsText`, `subtitleText`, `pauseAfterMs`, `sceneTag`) unter Anwendung des globalen Lexikons und der `{Original|Aussprache}`-Marker.
  - `services/tts.ts`: Spricht den lokalen Supertonic-V3-Container (`host.containers.internal:8088` / `127.0.0.1:8088`, `lang: "de"`) an und cached Zeilen-WAVs.
  - `services/renderer.ts`: `ffmpeg`-Pipeline für Audio-Montage, 2-Minuten-Vormischung, nahtlose Serien-Video-Loops (`xfade`), Atmo-Ducking und exakte `.ass`/`.srt`-Untertitel aus den gemessenen WAV-Dauern.
  - `services/studio-ai.ts`: Zwei getrennte KI-Modi mit freier Modellwahl (**Story-/Plot-Werkstatt** & **Lektorats-Prozessor**).
- **Frontend (Alpine.js + DaisyUI Split-Screen):**
  - **Links (Monospace-Editor):** Live-Wortzahl, geschätzte Laufzeit (`mm:ss`), Sprecheranteile, `Strg+L` (markierten Block ans Lektorat senden), `Strg+Alt+P` (markierte Zeile/Passage sofort über Supertonic vorhören).
  - **Rechts (Modi):** Umschaltbar zwischen **Plot & Figuren**, **Lektorat** und **Audio-/Video-Render** (Stufe 1: Zeile, Stufe 2: 2-Min.-Vormischung, Stufe 3: Voll-Render).

---

## 4. Umsetzungsplan (4 Phasen)

1. **Phase 1 – Kern, Parser & Aussprache-Test:**
   - App-Gerüst `apps/schattenbild` (Port `3007`), Markdown+YAML-Storage, Skript-Parser (`[Sprecher]`, `[0.4s]`, `{Original|Aussprache}`), globales Lexikon + Aussprache-Check auf Supertonic V3.
2. **Phase 2 – Split-Screen-Editor & KI-Werkstatt/Lektorat:**
   - Monospace-Editor mit Live-Metriken (`mm:ss`), `Strg+L` ins Lektorat, `Strg+Alt+P` für Zeilen-Audio-Vorschau, Story-Werkstatt für YAML-Plot & Figuren.
3. **Phase 3 – Audio-Montage, 2-Min.-Vormischung & Untertitel:**
   - `ffmpeg`-Concat mit Pausen + Atmo-Mix, automatische `.srt`/`.ass`-Generierung aus den realen WAV-Längen, 2-Minuten-Vormischung im Browser anhörbar.
4. **Phase 4 – Video-Loops & Voll-Render:**
   - Nahtloses Loopen/Überblenden der 2–4 Serien-Clips (`xfade` bei Szenenwechseln), optional eingebrannte `.ass`-Untertitel + `.srt`-Export für YouTube.
