# Skaldmate – Spielanleitung & System-Übersicht

Skaldmate ist eine interaktive Story- & RPG-Engine mit Weltbaum, Spielleiter-Regie, persistenten Charakteren, Inventar und einer integrierten KI-Werkstatt.

---

## 1. Die 5 Bausteine (Was gehört wohin?)

### 🧑 Persona (Wer du bist)

- Beschreibt deine eigene Figur (Name, Rolle, Aussehen, Eigenschaften, Hintergrund, Stimme).
- Eine Persona kannst du als **Standard** markieren, sodass sie bei neuen Szenen automatisch vorausgewählt ist.

### 🎭 Charaktere (Begleiter & Orts-NPCs)

- **Begleiter (`characterIds` in Szene/Chat):** Die feste _Reisegruppe_, die von Ort zu Ort mitgeht.
- **Ortsgebundene Charaktere (`residentIds` am Ort):** Figuren, die fest zu einem Ort gehören (z. B. _Lena_ in _Lenas Wohnung_, Gastwirte, Händler). Sie stoßen automatisch zur Szene, sobald du ihren Ort betrittst.
- **Clan / Zugehörigkeit:** Rein informatives Feld (z. B. Fraktion, Haus, Familie), das Spielleiter und Charakter im Prompt sehen.
- **🏷️ Tags:** Dienen zum Filtern der Charakter-Sidebar über die Tag-Bubbles oben (z. B. `fantasy`, `light-fantasy`, `dark-fantasy`, `nsfw`).
- **Erster Auftritt (`greeting`):** Wird nur einmalig beim Start einer neuen Session ausgespielt.

### 📍 Orte, Weltenbaum & Portale

- **Hierarchie (`parentId`):** Baue deine Welten als Baum auf, z. B.:
  `Terra → Fichtenberg → Platanenstraße 4 → Stefans Wohnung / Lenas Wohnung`
- **Praxis-Tipp für Beschreibungen:** Die Beschreibungen aller übergeordneten Orte werden als Kontext mitgegeben. Halte Root-Welten (_Terra_, _Eternia_) und Städte knapp (1–2 Sätze Grundstimmung) und packe konkrete Details in den jeweiligen Zielraum.
- **Bewegung im Baum:** Der Spielleiter sieht als _„Direkt erreichbare Orte“_ automatisch den **Eltern-Ort**, **Kind-Orte** und **Geschwister-Orte** – innerhalb eines Universums bleibt alles sauber getrennt.
- **🌀 Portale & Rückreisestein:** Über _„Portale / Verbundene Orte“_ im Orts-Editor verknüpfst du gezielte Übergänge zwischen Welten (z. B. von _Stefans Wohnung_ direkt in _Der Schwarze Kelch_ in _Eternia_).
  - Beim Durchqueren eines Portals bekommst du automatisch einen **`Rückreisestein (→ <Herkunftsort>)`** ins Inventar.
  - Sobald du ihn benutzt (oder der Spielleiter die Rückkehr auslöst), kehrst du an den Ursprungsort zurück und der Stein verschwindet wieder aus dem Inventar.

### 🎬 Spielleiter (Game Master)

- Steuert Erzählstimme, Tempo (`immer`, `dann_und_wann`, `nur_bei_aenderungen`), Regie-Anweisungen und ob standardmäßig spontane Nebenfiguren (`allowExtras`) auftreten dürfen.
- **Wichtig:** In Szenen und Chats muss bei `Spielleiter` immer ein echter Spielleiter eingetragen sein (keine Charakter-ID).
- **Modell-Unabhängigkeit:** Auch unzensierte Modelle ohne natives JSON-Schema (z. B. `google/gemma-4-31b-it`) werden in der Regie per automatischem Text-JSON-Fallback voll unterstützt (inkl. Nebenfiguren, Ortswechsel, Inventar und Merkzettel).

### 📖 Szene (Vorlage) vs. 💬 Chat (Laufende Session)

- **Szene (Vorlage):** Dein wiederverwendbarer Bauplan (Ort, Besetzung, Spielleiter, Start-Zustand, Start-Notizen, optionales `Spontane Nebenfiguren`-Override: _Wie Spielleiter / Ja / Nein_).
- **Chat (Session):** Ein gestarteter Durchlauf auf Basis einer Vorlage.
  - Beim Start erzeugt der Spielleiter einmalig einen **Start-Plot** im geheimen Merkzettel und hängt einen passenden **Buch-Untertitel** an den Szenentitel (z. B. `Feierabend in Fichtenberg – Das Paket vor der Tür`). Danach bleibt der Titel stabil wie bei einem Buch.

---

## 2. Im laufenden Chat

### Schreibkonventionen

- `*Handlung oder Geste*` – Aktionen, Körpersprache, Mimik
- `"Wörtliche Rede"` – gesprochene Dialoge
- `(Stiller Gedanke)` – innere Gedanken; andere Charaktere können sie **nicht** hören und nicht darauf reagieren
- `[Regieanweisung]` – OOC-Hinweis direkt an den Spielleiter (z. B. `[Zeitsprung zum nächsten Morgen]`, `[Es klopft an der Tür]`)
- `@Name` – spricht gezielt eine anwesende Figur an

### Steuerung & Menüs

- **Obere Leiste:** Scrollt beim Lesen im Chat automatisch nach oben weg und erscheint sofort wieder, sobald du ein Stück nach oben scrollst.
- **`▶ Weiter`:** Lässt Spielleiter & Charaktere ohne eigene Eingabe weiterspielen.
- **`🖼 Szene`:** Generiert ein Bild zur aktuellen Situation.
- **`⚙️ Zustand` (oben rechts / `⋮`-Menü):**
  - **Ort-Dropdown, `🗺` Karte, `🖼` Ortsbild**
  - **Gruppe / Vor Ort:** Antippen eines Charakter-Badges löst sofort einen **Einzelruf** dieses Charakters aus.
  - **Chat-Name, Spontane Nebenfiguren, Text-/Bild-Modell** live anpassen
  - **Aktueller Szenenzustand** & **🎒 Tasche / Gepäck** (inkl. Rückreisestein)
  - **🗝️ Spielleiter-Merkzettel (`gmNotes`):** Nur für dich und den Spielleiter sichtbar – Charaktere kennen diese Notizen nicht.
  - **`🔍 Initialer Prompt`:** Zeigt den aktuell aufgelösten Kontext inkl. Makros.
  - **Aktionen:** `💾 Als Szene`, `📓 Nach NoteMate` (Markdown-Export mit TTS-Stimmen), `📋 Klonen`, `🗑 Löschen`.
- **`🛠 Einstellungen`:** Chat-Schriftgröße (`Klein`, `Normal`, `Groß`, `Sehr groß`).
- **Pull-to-Sync (Touch):** Am unteren Ende des Chats nach oben ziehen synchronisiert den Chat-Stand (z. B. nach Werkstatt-Änderungen).

---

## 3. Die Werkstatt (`🧠`)

Die Werkstatt ist dein kontextsensitiver KI-Assistent mit direktem Zugriff auf alle Skaldmate-Daten (`list`, `get`, `save`, `update_session`, `delete`).

- **Empfohlene Modell-Aufteilung:**
  - **Werkstatt:** Ein Tool-starkes Modell wie **`Grok 4.20 (Tools + Unfiltered)`** (oder `DeepSeek V4 Flash` / `Gemma 4 31B`).
  - **Live-Spielen:** **`google-gemma-4-31b-it`** für günstige, unzensierte Rollenspiel-Dialoge.
- **Praxis-Tipp:** Für Änderungen an einer _Vorlage_ aktualisiert die Werkstatt die Szene; für Änderungen an deinem _gerade geöffneten Chat_ nutzt sie `skaldmate_update_session`.

---

## 4. Makrosyntax

Makros funktionieren in Chat-Nachrichten, Orts-/Charakterfeldern und Szenen-Vorlagen:

- `{{random:Kaffee, Tee, Wasser}}` oder `{{random_of:A|B|C}}` – wählt zufällig einen Eintrag
- `{{roll:1d10}}`, `{{roll:2d20}}`, `{{roll:2d6+3}}` – RPG-Würfel
- `{{rand:1-100}}` – Zufallszahl im Bereich
- `{{time}}`, `{{date}}`, `{{timestamp}}` – aktuelle Uhrzeit / Datum / Zeitstempel
- `{{var:=wert}}` / `{{-var:=wert}}` / `{{$var}}` – Session-Variable setzen (sichtbar / still) und wieder auslesen
- `{{random_character: Name=Trix, neugierige Koboldin}}` / `{{random_characters: 2-3, zwielichtige Gäste}}` – erzeugt beim Szenen-Start oder Orts-Betritt passende Charaktere (Aussehen + Charakterzüge aus dem Szenen-/Orts-Kontext), die nur in diesem Chat leben
- `{{random_location: Name=Keller, verstecktes Gewölbe}}` / `{{random_locations: 2, Nebenräume}}` – erzeugt beim Start passende zukünftige Orte (`sessionLocations`), die nur in dieser Session leben und direkt über den Spielleiter betreten werden können
- `{{sl: ...}}` / `{{gm: ...}}` – geheimer Regie-Block: geht an den Spielleiter (inkl. aufgelöster `{{random_character:...}}`-Makros darin), wird aber im sichtbaren Chatverlauf ausgeblendet
