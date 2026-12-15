/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { expandMacros } from "../macros.ts";
import { getGameMaster, getPersona, listCharacters, listLocations } from "../storage.ts";
import type { Character, Location, Persona, StorySession } from "../types.ts";
import { getDirectlyConnectedLocations, resolveLocationChain } from "./history.ts";
import { mergeSessionCharacters, mergeSessionLocations, replaceRemainingRandomCharMacros, replaceRemainingRandomLocMacros } from "./spawning.ts";

export function buildContextHeader(
  locationChain: Location[],
  allLocations: Location[],
  persona: Persona | null,
  partyCharacters: Character[],
  residentCharacters: Character[],
  sceneState: string,
  inventory: string[] = [],
  storyTime = "",
): string {
  const parts: string[] = [];
  const currentLocation = locationChain[locationChain.length - 1] ?? null;

  if (currentLocation) {
    const pathNames = locationChain.map((l) => l.name).join(" > ");
    const parentNotes = locationChain
      .slice(0, -1)
      .map((p) => `${p.name}: ${p.description}`)
      .filter(Boolean)
      .join(" | ");

    const connectedLocs = getDirectlyConnectedLocations(currentLocation, allLocations)
      .map(({ location: l, isPortal }) => `[${l.id}] ${l.name}${isPortal ? " (Portal)" : ""}`)
      .join(", ");

    parts.push(
      [
        `AKTUELLER ORT: ${currentLocation.name} (Pfad: ${pathNames})`,
        `Beschreibung: ${
          replaceRemainingRandomLocMacros(replaceRemainingRandomCharMacros(currentLocation.description, residentCharacters), allLocations)
        }`,
        `Atmosphäre: ${currentLocation.atmosphere}`,
        currentLocation.details ? `Details: ${currentLocation.details}` : "",
        currentLocation.mapPrompt
          ? `Räumlicher Aufbau / Karte: ${
            replaceRemainingRandomLocMacros(replaceRemainingRandomCharMacros(currentLocation.mapPrompt, residentCharacters), allLocations)
          }`
          : "",
        parentNotes ? `Übergeordneter Kontext: ${parentNotes}` : "",
        connectedLocs ? `Direkt erreichbare Orte (für Ortswechsel): ${connectedLocs}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }

  if (storyTime.trim()) {
    parts.push(`AKTUELLE SPIELZEIT: ${storyTime.trim()}`);
  }

  if (persona) {
    parts.push(
      `SPIELER-PERSONA: ${persona.name}${persona.role ? ` (${persona.role})` : ""}${persona.traits ? ` | Eigenschaften: ${persona.traits}` : ""}${
        persona.appearance ? ` | Aussehen: ${persona.appearance}` : ""
      }`,
    );
  }

  const formatCharacterLine = (c: Character, badge = ""): string => {
    const details = [
      c.clan ? `Clan=${c.clan}` : "",
      c.tags?.length ? `Tags=${c.tags.join(", ")}` : "",
      c.inventory?.length ? `Inventar=${c.inventory.join(", ")}` : "",
      c.appearance ? `Aussehen=${c.appearance}` : "",
      `Persönlichkeit=${c.personality || "—"}`,
      `Ziele=${c.goals || "—"}`,
      `Stil=${c.speechStyle || "natürlich"}`,
    ]
      .filter(Boolean)
      .join("; ");
    return `- [${c.id}] ${c.name}${c.role ? ` (${c.role})` : ""}${badge ? ` ${badge}` : ""}: ${details}`;
  };

  if (partyCharacters.length > 0) {
    const partyLines = partyCharacters.map((c) => formatCharacterLine(c));
    parts.push(`REISEGRUPPE (Begleiter, die mitreisen):\n${partyLines.join("\n")}`);
  }

  if (residentCharacters.length > 0) {
    const resLines = residentCharacters.map((c) => formatCharacterLine(c, "[Orts-NPC]"));
    parts.push(`ORTS-BEWOHNER (fest an '${currentLocation?.name ?? "diesem Ort"}' gebunden):\n${resLines.join("\n")}`);
  }

  if (inventory.length > 0) {
    parts.push(`TASCHE / GEPÄCK: ${inventory.join(", ")}`);
  }

  if (sceneState) {
    parts.push(`AKTUELLER SZENENZUSTAND: ${sceneState}`);
  }

  return parts.join("\n\n");
}

export function detectMentionedCharacters(text: string, characters: Character[]): string[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  return characters
    .filter((c) => {
      const nameLower = c.name.toLowerCase();
      return lower.includes(`@${nameLower}`) || lower.includes(nameLower);
    })
    .map((c) => c.id);
}

/**
 * Builds a complete human-readable preview of the initial/current prompt parameters
 * sent to the Game Master and active characters for a session.
 */
export async function buildSessionPromptPreview(session: StorySession): Promise<string> {
  const [globalLocations, persona, gm, allCharacters] = await Promise.all([
    listLocations(),
    session.personaId ? getPersona(session.personaId) : Promise.resolve(null),
    getGameMaster(session.gameMasterId),
    listCharacters(),
  ]);
  const allLocations = mergeSessionLocations(globalLocations, session);

  const locationChain = resolveLocationChain(session.locationId, allLocations);
  const currentLocation = locationChain[locationChain.length - 1] ?? null;
  const basePartyCharacters = allCharacters.filter((c) => session.characterIds.includes(c.id));
  const partySet = new Set(session.characterIds);
  const baseResidentCharacters = currentLocation && Array.isArray(currentLocation.residentIds)
    ? allCharacters.filter((c) => currentLocation.residentIds.includes(c.id) && !partySet.has(c.id))
    : [];
  const { partyCharacters, residentCharacters } = mergeSessionCharacters(
    session,
    currentLocation,
    basePartyCharacters,
    baseResidentCharacters,
  );
  const allPresent = [...partyCharacters, ...residentCharacters];

  const vars = { ...(session.variables || {}) };
  const macroCtx = { userName: persona?.name, vars };

  const sessionMetaSection = [
    `=== SZENE & PARAMETER: ${session.title} ===`,
    `Text-Modell: ${session.modelId || "(Standard)"}`,
    `Bild-Modell: ${session.imageModelId || "(Standard)"}`,
    Object.keys(vars).length > 0 ? `Variablen: ${Object.entries(vars).map(([k, v]) => `${k}=${v}`).join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const hasResolvedContext = Boolean(session.resolvedContext?.trim());
  const activeContextBlock = hasResolvedContext ? session.resolvedContext.trim() : expandMacros(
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
    macroCtx,
  );

  const gmSection = gm
    ? [
      `=== SPIELLEITER: ${gm.name} (Stil: ${gm.style || "neutral"}, Frequenz: ${gm.narrationFrequency}, Modell: ${gm.modelId || "Standard"}) ===`,
      expandMacros(gm.systemPrompt || "(Standard-Spielleiter-Prompt)", macroCtx),
    ].join("\n")
    : "";

  const personaSection = persona
    ? expandMacros(
      [
        `=== MEINE PERSONA: ${persona.name}${persona.role ? ` (${persona.role})` : ""} ===`,
        persona.appearance ? `Aussehen: ${persona.appearance}` : "",
        persona.traits ? `Eigenschaften: ${persona.traits}` : "",
        persona.background ? `Hintergrund: ${persona.background}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      macroCtx,
    )
    : "";

  const charMetaLines = allPresent.map((c) => {
    const rel = c.relationships ? ` | Beziehungen: ${expandMacros(c.relationships, { userName: persona?.name, charName: c.name, vars })}` : "";
    return `- ${c.name}${c.role ? ` (${c.role})` : ""}: Modell=${c.modelId || "(Session-Standard)"}${rel}`;
  });
  const charMetaSection = charMetaLines.length > 0 ? `=== CHARAKTER-PARAMETER ===\n${charMetaLines.join("\n")}` : "";

  const locationMapNote = currentLocation?.mapPrompt
    ? `=== ORTSKARTE / LAGE (${currentLocation.name}) ===\n${expandMacros(currentLocation.mapPrompt, macroCtx)}`
    : "";

  const summarySection = session.compressedSummary?.trim() ? `=== KOMPRIMIERTE VORGESCHICHTE ===\n${session.compressedSummary.trim()}` : "";

  const gmNotesSection = session.gmNotes?.trim() ? `=== GEHEIME SL-NOTIZEN ===\n${expandMacros(session.gmNotes.trim(), macroCtx)}` : "";

  return [
    sessionMetaSection,
    gmSection,
    personaSection,
    charMetaSection,
    `=== GELADENER KONTEXT (aufgelöste Makros) ===\n${activeContextBlock}`,
    locationMapNote,
    summarySection,
    gmNotesSection,
  ]
    .filter(Boolean)
    .join("\n\n");
}
