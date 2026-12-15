/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { generateText, Output } from "ai";
import type { z } from "zod";
import { expandMacros } from "../macros.ts";
import type { Character, GameMaster, Location, Persona, StorySession } from "../types.ts";
import { formatHistoryForPrompt } from "./history.ts";
import { DEFAULT_TONE_AND_WORLD_PROMPT, directorPlanSchema, resolveTextModel, stripNullishValues } from "./model.ts";
import { buildContextHeader, detectMentionedCharacters } from "./prompts.ts";

export async function runGameMasterDirector(
  gm: GameMaster | null,
  session: StorySession,
  locationChain: Location[],
  allLocations: Location[],
  persona: Persona | null,
  partyCharacters: Character[],
  residentCharacters: Character[],
  userText: string,
): Promise<z.infer<typeof directorPlanSchema>> {
  const allPresent = [...partyCharacters, ...residentCharacters];
  const model = resolveTextModel(gm?.modelId || session.modelId);
  const contextBlock = session.resolvedContext ||
    expandMacros(
      buildContextHeader(
        locationChain,
        allLocations,
        persona,
        partyCharacters,
        residentCharacters,
        session.sceneState,
        session.inventory,
        session.storyTime,
      ),
      { userName: persona?.name, vars: session.variables },
    );
  const historyBlock = formatHistoryForPrompt(session);

  const allowExtras = session.allowExtras ?? (gm?.allowExtras !== false);
  const allowLocations = session.allowLocations ?? (gm?.allowLocations !== false);
  const isSoloScene = allPresent.length === 0 && !allowExtras;
  const freq = gm?.narrationFrequency ?? "dann_und_wann";
  const narrationRule = isSoloScene
    ? "7. WICHTIG (Solo-Szene ohne andere Figuren): Du bist der einzige Erzähler. Antworte IN JEDER RUNDE auf die Aktion des Spielers in `narrationBefore` oder `narrationAfter` (1-4 stimmungsvolle, konkrete Sätze zu Umgebung, Beobachtungen und Konsequenzen)."
    : freq === "immer"
    ? "7. Erzähle IN JEDER RUNDE eine kurze, atmosphärische Beobachtung (1-3 Sätze) über Umgebung, Stimmung oder Körpersprache in `narrationBefore` oder `narrationAfter`."
    : freq === "nur_bei_aenderungen"
    ? "7. Füge `narrationBefore` oder `narrationAfter` NUR dann hinzu, wenn sich an der Umgebung, Handlung oder Situation etwas Wesentliches ändert (sonst leer lassen)."
    : "7. Streue ab und zu (etwa alle 2-4 Züge oder bei Stimmungswechseln) eine kurze Stimme aus dem Off (Atmosphäre, Umgebungsdetail, kleine Beobachtung) in `narrationBefore` oder `narrationAfter` ein – nicht in jeder Runde, aber so, dass die Szene lebendig bleibt.";

  const extrasRule = allowExtras
    ? "5. Falls situativ ein spontaner Statist/Gast oder eine neu eintretende/genannte Nebenfigur (z. B. Kellnerin, Passant, Ehemann, Wache) handeln oder sprechen soll, nutze optional `extras` (max. 2)."
    : "5. WICHTIG: Es dürfen KEINE spontanen Statisten oder neuen Nebenfiguren erzeugt werden – lasse `extras` immer leer ([]).";
  const locationsRule = allowLocations
    ? "6. Wenn die Gruppe einen völlig neuen, bisher nicht bekannten Schauplatz betritt, kannst du optional `newLocation` mit `name`, `description` und `atmosphere` anlegen (ohne `nextLocationId` zu raten)."
    : "6. WICHTIG: Es dürfen KEINE spontanen neuen Orte erzeugt werden – lasse `newLocation` immer weg.";

  const timeRule = session.storyTime?.trim()
    ? "12. ZEITGEFÜHL: Behalte die AKTUELLE SPIELZEIT im Blick. Schätze bei Aktionen, Wegen und Wartezeiten realistisch ein, wie viel Zeit vergeht (z. B. 5 Min. Kaffee, 30 Min. Fußweg, Zeitsprung über Nacht), und gib die neue Spielzeit kompakt in `storyTimeUpdate` zurück (im selben Format wie bisher)."
    : "12. ZEITGEFÜHL: Wenn die Szene oder eine OOC-Anweisung eine konkrete Uhrzeit/Tageszeit vorgibt, führe sie in `storyTimeUpdate` fort; andernfalls lasse `storyTimeUpdate` leer.";

  const systemPrompt = [
    gm?.systemPrompt ||
    "Du bist ein neutraler, aufmerksamer Spielleiter einer interaktiven Geschichte.",
    "Deine Aufgabe als Regisseur:",
    "1. Entscheide autark, welche anwesenden Charaktere (aus REISEGRUPPE oder ORTS-BEWOHNER) auf die aktuelle Situation wirklich reagieren (0, 1 oder 2 – NICHT stumpf alle der Reihe nach!).",
    "2. Wenn ein Charakter direkt angesprochen/erwähnt wird, gehört seine ID in `speakers`.",
    "3. Text in eckigen Klammern [...] sind direkte OOC-Regieanweisungen des Spielers an dich (z. B. Zeitsprung, Ereignis, Ortswechsel). Setze sie in `narrationBefore` / `nextLocationId` / `sceneStateUpdate` um. Text in runden Klammern (...) sind stille, unausgesprochene Gedanken (andere Charaktere können sie nicht hören).",
    "4. Wenn die Gruppe explizit an einen anderen bekannten Ort geht, setze `nextLocationId` auf dessen exakte ID.",
    extrasRule,
    locationsRule,
    narrationRule,
    "8. Nutze in `speakers` ausschließlich exakte IDs aus REISEGRUPPE oder ORTS-BEWOHNER.",
    "9. Berücksichtige das mitgeführte Inventar (TASCHE / GEPÄCK des Spielers sowie das Inventar der Charaktere) aktiv bei Aktionen, Zugängen und Problemlösungen, und pflege `inventoryAdd` / `inventoryRemove`, wenn Gegenstände gefunden, erhalten, abgegeben oder verbraucht werden.",
    "10. Nutze `gmNotesUpdate` (kompakt), um dir verdeckte Hinweise, offene Plot-Fäden oder geplante Konsequenzen für spätere Züge zu merken.",
    "11. WICHTIG: Sprich und handle in `narrationBefore` und `narrationAfter` NIEMALS für den Spieler oder für Charaktere aus REISEGRUPPE / ORTS-BEWOHNER (keine wörtliche Rede, keine Gedanken, keine eigenmächtigen Aktionen von ihnen). Dafür sind ausschließlich `speakers` bzw. der Spieler selbst zuständig.",
    timeRule,
    DEFAULT_TONE_AND_WORLD_PROMPT,
  ].join("\n");

  const returnLocId = session.variables["portal_return_location_id"] || "";
  const returnLocName = session.variables["portal_return_location_name"] || returnLocId;
  const returnStoneHint = returnLocId
    ? `RÜCKREISE-PORTAL: Der Spieler trägt einen Rückreisestein im Inventar, der zurück nach [${returnLocId}] ${returnLocName} führt. Wenn der Spieler den Rückreisestein benutzt/aktiviert, setze nextLocationId="${returnLocId}".`
    : "";

  const prompt = expandMacros(
    [
      contextBlock,
      returnStoneHint,
      session.gmNotes.trim() ? `GEHEIMER SPIELLEITER-MERKZETTEL (NUR FÜR DICH, CHARAKTERE KENNEN DIESEN NICHT):\n${session.gmNotes.trim()}` : "",
      historyBlock,
      userText ? `NEUE AKTION DES SPIELERS: ${userText}` : "Der Spieler lässt die Szene ohne eigene Aktion weiterlaufen.",
    ]
      .filter(Boolean)
      .join("\n\n"),
    { userName: persona?.name },
  );

  const sanitizePlan = (rawPlan: z.infer<typeof directorPlanSchema>): z.infer<typeof directorPlanSchema> => {
    const validCharIds = new Set(allPresent.map((c) => c.id));
    const validLocIds = new Set(allLocations.map((l) => l.id));
    const filteredSpeakers = (rawPlan.speakers ?? [])
      .filter((id) => validCharIds.has(id))
      .slice(0, 3);
    const nextLoc = rawPlan.nextLocationId && validLocIds.has(rawPlan.nextLocationId) ? rawPlan.nextLocationId : undefined;
    const rawNewLoc = allowLocations && !nextLoc && rawPlan.newLocation?.name?.trim()
      ? {
        name: rawPlan.newLocation.name.trim(),
        description: (rawPlan.newLocation.description ?? "").trim(),
        atmosphere: (rawPlan.newLocation.atmosphere ?? "").trim(),
        parentId: rawPlan.newLocation.parentId && validLocIds.has(rawPlan.newLocation.parentId) ? rawPlan.newLocation.parentId : undefined,
      }
      : undefined;
    return {
      ...rawPlan,
      speakers: filteredSpeakers,
      extras: allowExtras ? (rawPlan.extras ?? []).slice(0, 2) : [],
      nextLocationId: nextLoc,
      newLocation: rawNewLoc,
    };
  };

  try {
    const result = await generateText({
      model,
      system: systemPrompt,
      output: Output.object({ schema: directorPlanSchema }),
      prompt,
    });
    return sanitizePlan(result.output);
  } catch {
    // Fallback for uncensored / instruct models without native json_schema support
    try {
      const jsonInstruction = [
        systemPrompt,
        'FORMAT-REGEL: Antworte ausschließlich mit einem einzigen validen JSON-Objekt (ohne Text davor oder danach) nach diesem Schema: {"speakers": string[], "extras": [{"name": string, "role": string, "dialogue": string}], "narrationBefore": string, "narrationAfter": string, "nextLocationId": string, "newLocation": {"name": string, "description": string, "atmosphere": string, "parentId": string}, "storyTimeUpdate": string, "sceneStateUpdate": string, "inventoryAdd": string[], "inventoryRemove": string[], "gmNotesUpdate": string}.',
      ].join("\n\n");
      const fallback = await generateText({
        model,
        system: jsonInstruction,
        prompt,
      });
      const jsonMatch = fallback.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsedJson = stripNullishValues(JSON.parse(jsonMatch[0]));
        const validated = directorPlanSchema.safeParse(parsedJson);
        if (validated.success) {
          return sanitizePlan(validated.data);
        }
      }
    } catch {
      // fall through to deterministic speaker / solo narrator fallback
    }

    if (allPresent.length === 0) {
      try {
        const soloReply = await generateText({
          model,
          system: [
            gm?.systemPrompt || "Du bist ein neutraler, aufmerksamer Spielleiter einer interaktiven Geschichte.",
            "Antworte direkt mit einer kurzen, stimmungsvollen Erzählung (2-4 Sätze) auf die Aktion des Spielers. Kein JSON, keine Meta-Kommentare, handle niemals für den Spieler.",
            DEFAULT_TONE_AND_WORLD_PROMPT,
          ].join("\n"),
          prompt,
        });
        const text = soloReply.text.trim();
        if (text) {
          return { speakers: [], extras: [], narrationAfter: text };
        }
      } catch {
        // fall through
      }
    }

    const mentioned = detectMentionedCharacters(userText, allPresent);
    return {
      speakers: mentioned.length > 0 ? mentioned.slice(0, 2) : (allPresent[0] ? [allPresent[0].id] : []),
      extras: [],
    };
  }
}

export async function generateCharacterReply(
  char: Character,
  session: StorySession,
  locationChain: Location[],
  allLocations: Location[],
  persona: Persona | null,
  partyCharacters: Character[],
  residentCharacters: Character[],
): Promise<string> {
  const model = resolveTextModel(char.modelId || session.modelId);
  const contextBlock = buildContextHeader(
    locationChain,
    allLocations,
    persona,
    partyCharacters,
    residentCharacters,
    session.sceneState,
    session.inventory,
    session.storyTime,
  );
  const historyBlock = formatHistoryForPrompt(session);

  const systemPrompt = [
    `Du spielst ausschließlich die Rolle von "${char.name}".`,
    char.role ? `Rolle: ${char.role}` : "",
    char.clan ? `Clan / Zugehörigkeit: ${char.clan}` : "",
    char.tags?.length ? `Tags: ${char.tags.join(", ")}` : "",
    char.inventory?.length ? `Dein mitgeführtes Inventar: ${char.inventory.join(", ")}` : "",
    char.appearance ? `Aussehen: ${char.appearance}` : "",
    char.personality ? `Charakterzüge & Persönlichkeit: ${char.personality}` : "",
    char.goals ? `Ziele & Motivation: ${char.goals}` : "",
    char.speechStyle ? `Sprechstil: ${char.speechStyle}` : "",
    char.exampleDialogue ? `Typische Beispielsätze:\n${char.exampleDialogue}` : "",
    char.relationships ? `Beziehungen zu anderen: ${char.relationships}` : "",
    "Regeln: Antworte auf Deutsch direkt aus der Perspektive von " + char.name +
    " (Dialog und kurze Handlungen/Gesten, z. B. *sieht sich um*). Berücksichtige dein mitgeführtes Inventar und TASCHE / GEPÄCK des Spielers plausibel. Text in runden Klammern (...) in Nachrichten des Spielers oder anderer Figuren sind stille, unausgesprochene Gedanken – du kannst sie nicht hören und darfst nicht auf sie reagieren, als wären sie laut gesagt worden. Sprich niemals für den Spieler oder andere Charaktere. Beginne deine Antwort nicht mit deinem eigenen Namen.",
    DEFAULT_TONE_AND_WORLD_PROMPT,
  ]
    .filter(Boolean)
    .join("\n");

  const prompt = expandMacros(
    [
      contextBlock,
      historyBlock,
      `Wie reagiert ${char.name} jetzt?`,
    ].join("\n\n"),
    { userName: persona?.name, charName: char.name, vars: session.variables },
  );

  try {
    const result = await generateText({
      model,
      system: systemPrompt,
      prompt,
    });
    return result.text.trim();
  } catch (err) {
    const modelLabel = char.modelId || session.modelId || "Standardmodell";
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`${char.name} (${modelLabel}): ${reason}`);
  }
}
