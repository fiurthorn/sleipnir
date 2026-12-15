/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Hilfe-Modal mit Spielanleitung, Schreibkonventionen und Makrosyntax. */
export const SkaldHelpModal = () => (
  <div
    x-show="showHelpModal"
    x-on:click="if ($event.target === $event.currentTarget) closeHelpModal()"
    class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
    style="display: none;"
  >
    <div class="card bg-base-200 border border-base-content/15 max-w-2xl w-full max-h-[90dvh] overflow-y-auto shadow-2xl">
      <div class="card-body gap-4">
        <div class="flex justify-between items-center border-b border-base-content/10 pb-2">
          <h3 class="font-bold text-base">📖 Skaldmate-Spielanleitung &amp; Makros</h3>
          <button type="button" class="btn btn-xs btn-ghost" x-on:click="closeHelpModal">✕</button>
        </div>

        <div class="space-y-4 text-xs sm:text-sm">
          <div>
            <h4 class="font-semibold text-primary mb-1.5">1. Weltbau &amp; Rollen (Was gehört wohin?)</h4>
            <ul class="space-y-1.5 text-base-content/85 list-disc list-inside">
              <li>
                <strong>Orte als Baum:</strong> Root-Universum (z. B. <em>Terra</em>, <em>Eternia</em>) → Stadt/Haus → Raum. Übergeordnete{" "}
                <em>Beschreibung</em> knapp halten (1–2 Sätze); Details in den Zielraum packen.
              </li>
              <li>
                <strong>Orts-NPCs vs. Gruppe:</strong> <em>Ortsgebundene Charaktere</em> am Ort stoßen automatisch dazu, sobald du dort bist. Die{" "}
                <em>Reisegruppe</em> einer Szene reist von Ort zu Ort mit.
              </li>
              <li>
                <strong>🌀 Portale &amp; Rückreisestein:</strong> Unter <em>Portale / Verbundene Orte</em>{" "}
                verlinkst du Weltenübergänge. Beim Durchqueren landet automatisch ein einmaliger <strong>Rückreisestein</strong>{" "}
                im Inventar, der dich zurückbringt und danach verschwindet.
              </li>
              <li>
                <strong>Charaktere:</strong> <em>Clan / Zugehörigkeit</em> geht informativ in den KI-Prompt; <em>Tags</em>{" "}
                filtern deine Charakter-Sidebar.
              </li>
              <li>
                <strong>Spielleiter vs. Szene vs. Chat:</strong> Spielleiter regeln Stil, Erzählhäufigkeit &amp; Standard für{" "}
                <em>Spontane Nebenfiguren</em> (pro Szene überschreibbar). Eine <strong>Szene</strong> ist die Vorlage; ein <strong>Chat</strong>{" "}
                ist der laufende Durchlauf (erhält beim Start einmalig einen Start-Plot &amp; Buch-Untertitel).
              </li>
            </ul>
          </div>

          <div>
            <h4 class="font-semibold text-primary mb-1.5">2. Im laufenden Chat</h4>
            <ul class="space-y-1 text-base-content/85 list-disc list-inside">
              <li>
                <code class="font-mono bg-base-300 px-1 rounded">*Handlung*</code>,{" "}
                <code class="font-mono bg-base-300 px-1 rounded">&quot;Rede&quot;</code>,{" "}
                <code class="font-mono bg-base-300 px-1 rounded">(stille Gedanken)</code> (andere Figuren hören sie nicht)
              </li>
              <li>
                <code class="font-mono bg-base-300 px-1 rounded">[Regieanweisung]</code> – OOC-Hinweis direkt an den Spielleiter (z. B.{" "}
                <span class="font-mono">[Zeitsprung zum Morgen]</span> oder <span class="font-mono">[Es klopft]</span>)
              </li>
              <li>
                <code class="font-mono bg-base-300 px-1 rounded">@Name</code> – spricht gezielt einen Charakter an (oder unter{" "}
                <strong>⚙️ Zustand</strong> auf den Charakter-Badge tippen = Einzelruf)
              </li>
              <li>
                <strong>⚙️ Zustand</strong> (oben rechts / ⋮ Menü): Ort wechseln, Gruppe/Bewohner ansprechen, Tasche/Inventar,{" "}
                <em>Spielleiter-Merkzettel</em>, <em>Prompt-Vorschau</em>, <em>Als Szene speichern</em>, <em>Klonen</em> &amp; <em>Nach NoteMate</em>.
              </li>
              <li>
                <strong>🛠 Einstellungen:</strong> Chat-Schriftgröße anpassen. <strong>🧠 Werkstatt:</strong>{" "}
                KI-Assistent zum Erstellen &amp; Pflegen von Figuren, Orten, Szenen und laufenden Chats.
              </li>
            </ul>
          </div>

          <div>
            <h4 class="font-semibold text-primary mb-1.5">3. Makrosyntax (in Nachrichten, Orten &amp; Charakteren)</h4>
            <ul class="space-y-1 text-base-content/85 list-disc list-inside font-mono text-xs">
              <li>
                <span class="bg-base-300 px-1 rounded">{"{{random:Kaffee, Tee, Wasser}}"}</span> /{" "}
                <span class="bg-base-300 px-1 rounded">{"{{random_of:A|B|C}}"}</span> – wählt zufällig einen Eintrag
              </li>
              <li>
                <span class="bg-base-300 px-1 rounded">{"{{roll:1d10}}"}</span>, <span class="bg-base-300 px-1 rounded">{"{{roll:2d20}}"}</span>,{" "}
                <span class="bg-base-300 px-1 rounded">{"{{roll:2d6+3}}"}</span> – würfelt RPG-Würfel
              </li>
              <li>
                <span class="bg-base-300 px-1 rounded">{"{{rand:1-100}}"}</span> – Zufallszahl von–bis
              </li>
              <li>
                <span class="bg-base-300 px-1 rounded">{"{{time}}"}</span>, <span class="bg-base-300 px-1 rounded">{"{{date}}"}</span>,{" "}
                <span class="bg-base-300 px-1 rounded">{"{{timestamp}}"}</span> – Uhrzeit / Datum / Zeitstempel
              </li>
              <li>
                <span class="bg-base-300 px-1 rounded">{"{{random_character: Name=Trix, neugierige Koboldin}}"}</span> /{" "}
                <span class="bg-base-300 px-1 rounded">{"{{random_characters: 2-3, Gäste}}"}</span>{" "}
                – erzeugt Session-Figuren direkt aus Szene oder Ort
              </li>
              <li>
                <span class="bg-base-300 px-1 rounded">{"{{random_location: Name=Keller, verstecktes Gewölbe}}"}</span> /{" "}
                <span class="bg-base-300 px-1 rounded">{"{{random_locations: 2, Nebenräume}}"}</span>{" "}
                – erzeugt zukünftige Session-Orte direkt in der Session
              </li>
              <li>
                <span class="bg-base-300 px-1 rounded">{"{{sl: Geheimer Regie-Hinweis}}"}</span> /{" "}
                <span class="bg-base-300 px-1 rounded">{"{{gm: ...}}"}</span>{" "}
                – geht an den Spielleiter (SL-Notizen), wird im Chat aber nicht angezeigt
              </li>
            </ul>
          </div>
        </div>

        <div x-show="error" class="alert alert-error py-1.5 px-2.5 text-xs" style="display: none;">
          <span x-text="error" />
        </div>

        <div class="card-actions justify-end pt-1">
          <button type="button" class="btn btn-xs btn-primary" x-on:click="closeHelpModal">Verstanden</button>
        </div>
      </div>
    </div>
  </div>
);
