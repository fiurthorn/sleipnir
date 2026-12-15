/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { generateText, Output } from "ai";
import { expandMacros } from "../macros.ts";
import { getGameMaster, getPersona, listCharacters, listLocations, saveSession } from "../storage.ts";
import type { StorySession } from "../types.ts";
import { resolveLocationChain } from "./history.ts";
import { resolveTextModel, sceneOpeningSchema } from "./model.ts";
import { buildContextHeader } from "./prompts.ts";
import {
  appendGmNotes,
  extractGmOnlyBlocks,
  mergeSessionCharacters,
  mergeSessionLocations,
  spawnSessionCharactersFromTexts,
  spawnSessionLocationsFromTexts,
} from "./spawning.ts";

/**
 * Generates an atmospheric opening narration (plus optional character greetings)
 * when a new story session starts.
 */
export async function initializeSceneSession(
  sessionInput: StorySession,
  customOpening?: string,
): Promise<StorySession> {
  const session: StorySession = {
    ...sessionInput,
    variables: { ...(sessionInput.variables || {}) },
    sessionCharacters: [...(sessionInput.sessionCharacters || [])],
    sessionLocations: [...(sessionInput.sessionLocations || [])],
    messages: [...sessionInput.messages],
  };

  if (session.messages.length > 0) return session;

  const [globalLocations, persona, gm, allCharacters] = await Promise.all([
    listLocations(),
    session.personaId ? getPersona(session.personaId) : Promise.resolve(null),
    getGameMaster(session.gameMasterId),
    listCharacters(),
  ]);
  let allLocations = mergeSessionLocations(globalLocations, session);

  const locationChain = resolveLocationChain(session.locationId, allLocations);
  const currentLocation = locationChain[locationChain.length - 1] ?? null;
  const basePartyCharacters = allCharacters.filter((c) => session.characterIds.includes(c.id));
  const partySet = new Set(session.characterIds);
  const baseResidentCharacters = currentLocation && Array.isArray(currentLocation.residentIds)
    ? allCharacters.filter((c) => currentLocation.residentIds.includes(c.id) && !partySet.has(c.id))
    : [];

  const spawnModelId = gm?.modelId || session.modelId;
  let locOpeningResolved = currentLocation?.openingMessage ?? "";

  if (currentLocation && !session.variables[`spawned_loc_${currentLocation.id}`]) {
    const [, locOpeningAfterLocSpawn] = await spawnSessionLocationsFromTexts({
      session,
      texts: [currentLocation.description, locOpeningResolved, currentLocation.mapPrompt],
      parentLocationId: currentLocation.id,
      locationChain,
      sceneToneContext: [customOpening || "", session.sceneState || ""].filter(Boolean).join("\n"),
      existingNames: allLocations.map((l) => l.name),
      modelId: spawnModelId,
    });
    allLocations = mergeSessionLocations(globalLocations, session);
    const [, nextLocOpening] = await spawnSessionCharactersFromTexts({
      session,
      texts: [currentLocation.description, locOpeningAfterLocSpawn ?? locOpeningResolved, currentLocation.mapPrompt],
      locationId: currentLocation.id,
      locationChain,
      sceneToneContext: [customOpening || "", session.sceneState || ""].filter(Boolean).join("\n"),
      existingNames: [...basePartyCharacters, ...baseResidentCharacters].map((c) => c.name),
      modelId: spawnModelId,
    });
    locOpeningResolved = nextLocOpening ?? locOpeningAfterLocSpawn ?? locOpeningResolved;
    session.variables[`spawned_loc_${currentLocation.id}`] = "1";
  }

  const [locSpawnedCustomOpening, locSpawnedSceneState, locSpawnedGmNotes] = await spawnSessionLocationsFromTexts({
    session,
    texts: [customOpening || "", session.sceneState || "", session.gmNotes || ""],
    parentLocationId: currentLocation?.id,
    locationChain,
    sceneToneContext: [customOpening || "", session.sceneState || "", currentLocation?.description || ""].filter(Boolean).join("\n"),
    existingNames: allLocations.map((l) => l.name),
    modelId: spawnModelId,
  });
  allLocations = mergeSessionLocations(globalLocations, session);

  const [resolvedCustomOpening, resolvedSceneState, resolvedGmNotes] = await spawnSessionCharactersFromTexts({
    session,
    texts: [locSpawnedCustomOpening, locSpawnedSceneState, locSpawnedGmNotes],
    locationId: undefined,
    locationChain,
    sceneToneContext: [customOpening || "", session.sceneState || "", currentLocation?.description || ""].filter(Boolean).join("\n"),
    existingNames: [...basePartyCharacters, ...baseResidentCharacters, ...(session.sessionCharacters || [])].map((c) => c.name),
    modelId: spawnModelId,
  });
  const expandedSceneState = resolvedSceneState ? expandMacros(resolvedSceneState, { userName: persona?.name, vars: session.variables }) : "";
  const { visibleText: visibleSceneState, gmBlocks: sceneStateGmBlocks } = extractGmOnlyBlocks(expandedSceneState);
  session.sceneState = visibleSceneState;
  const expandedGmNotes = resolvedGmNotes ? expandMacros(resolvedGmNotes, { userName: persona?.name, vars: session.variables }) : "";
  const { visibleText: cleanGmNotes, gmBlocks: innerGmBlocks } = extractGmOnlyBlocks(expandedGmNotes);
  session.gmNotes = cleanGmNotes;
  appendGmNotes(session, [...sceneStateGmBlocks, ...innerGmBlocks]);

  const { partyCharacters, residentCharacters } = mergeSessionCharacters(
    session,
    currentLocation,
    basePartyCharacters,
    baseResidentCharacters,
  );
  const allPresent = [...partyCharacters, ...residentCharacters];
  const now = () => new Date().toISOString();

  // Optional static opening message defined directly on the location
  if (locOpeningResolved.trim()) {
    const expandedLocOpening = expandMacros(locOpeningResolved.trim(), { userName: persona?.name, vars: session.variables });
    const { visibleText: visibleLocOpening, gmBlocks: locOpeningGmBlocks } = extractGmOnlyBlocks(expandedLocOpening);
    appendGmNotes(session, locOpeningGmBlocks);
    if (visibleLocOpening) {
      session.messages.push({
        id: crypto.randomUUID(),
        kind: "narrator",
        speakerName: currentLocation?.name || "Ort",
        content: visibleLocOpening,
        createdAt: now(),
      });
    }
  }

  // Optional custom opening dialog/prompt provided when creating the scene
  const expandedCustomOpening = resolvedCustomOpening.trim()
    ? expandMacros(resolvedCustomOpening.trim(), { userName: persona?.name, vars: session.variables })
    : "";
  const { visibleText: cleanCustomOpening, gmBlocks: customOpeningGmBlocks } = extractGmOnlyBlocks(expandedCustomOpening);
  appendGmNotes(session, customOpeningGmBlocks);
  if (cleanCustomOpening) {
    session.messages.push({
      id: crypto.randomUUID(),
      kind: "narrator",
      speakerName: gm?.name || "Eröffnung",
      content: cleanCustomOpening,
      createdAt: now(),
    });
  }

  try {
    const model = resolveTextModel(gm?.modelId || session.modelId);
    if (session.sceneState) {
      session.sceneState = expandMacros(session.sceneState, { userName: persona?.name, vars: session.variables });
    }
    if (session.gmNotes) {
      session.gmNotes = expandMacros(session.gmNotes, { userName: persona?.name, vars: session.variables });
    }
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
    session.resolvedContext = contextBlock;

    const baseOpeningInstruction = cleanCustomOpening
      ? "Führe diese Eröffnung als Spielleiter in 2-4 Sätzen fort und gib dem Spieler Raum für seinen ersten Zug."
      : "Eröffne diese neue Szene als Spielleiter in 3-5 stimmungsvollen Sätzen auf Deutsch: Beschreibe kurz den Ort, die Atmosphäre und wer gerade anwesend ist oder eintrifft, und lass dem Spieler Raum für seinen ersten Zug.";

    const structuredPrompt = [
      contextBlock,
      session.gmNotes.trim() ? `VORHANDENE SPIELLEITER-NOTIZEN:\n${session.gmNotes.trim()}` : "",
      cleanCustomOpening ? `BEREITS GESETZTER ERÖFFNUNGSDIALOG:\n${cleanCustomOpening}` : "",
      `${baseOpeningInstruction} Lege außerdem einen kompakten Einstiegs-Plot (initialPlot) und einen kurzen Buch-Untertitel (titleSubtitle, 2-5 Wörter) passend zum Szenentitel "${session.title}" fest.`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const plainTextPrompt = [
      contextBlock,
      session.gmNotes.trim() ? `VORHANDENE SPIELLEITER-NOTIZEN:\n${session.gmNotes.trim()}` : "",
      cleanCustomOpening ? `BEREITS GESETZTER ERÖFFNUNGSDIALOG:\n${cleanCustomOpening}` : "",
      `${baseOpeningInstruction} Antworte ausschließlich als reiner Fließtext (kein JSON).`,
    ]
      .filter(Boolean)
      .join("\n\n");

    let openingText = "";
    let titleUpdated = false;
    const applyOpeningMeta = (initialPlot?: string, rawSub?: string) => {
      const plot = initialPlot?.trim();
      if (plot) {
        session.gmNotes = session.gmNotes.trim() ? `${session.gmNotes.trim()}\n\nStart-Plot: ${plot}` : plot;
      }
      const sub = rawSub?.trim().replace(/^[–—:\-\s]+/, "").replace(/["„“'\n\r]/g, "");
      if (sub) {
        const suffixMatch = session.title.match(/\s+(#\d+)$/);
        const baseTitle = session.title.replace(/\s+#\d+$/, "").trim();
        if (baseTitle && !baseTitle.toLowerCase().includes(sub.toLowerCase())) {
          session.title = `${baseTitle} – ${sub}${suffixMatch ? ` ${suffixMatch[1]}` : ""}`;
          titleUpdated = true;
        }
      }
    };

    try {
      const result = await generateText({
        model,
        system: gm?.systemPrompt || "Du bist ein atmosphärischer, neutraler Spielleiter.",
        output: Output.object({ schema: sceneOpeningSchema }),
        prompt: structuredPrompt,
      });
      openingText = result.output.opening.trim();
      applyOpeningMeta(result.output.initialPlot, result.output.titleSubtitle);
    } catch {
      const fallbackText = await generateText({
        model,
        system: gm?.systemPrompt || "Du bist ein atmosphärischer, neutraler Spielleiter.",
        prompt: plainTextPrompt,
      });
      const raw = fallbackText.text.trim();
      const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
      const jsonCandidate = jsonMatch ? jsonMatch[1].trim() : raw;
      if (jsonCandidate.startsWith("{") && jsonCandidate.endsWith("}")) {
        try {
          const parsed = JSON.parse(jsonCandidate) as Record<string, unknown>;
          const textCandidate = parsed.opening ?? parsed.narrative ?? parsed.text ?? "";
          if (typeof textCandidate === "string" && textCandidate.trim()) {
            openingText = textCandidate.trim();
            applyOpeningMeta(
              typeof parsed.initialPlot === "string" ? parsed.initialPlot : undefined,
              typeof parsed.titleSubtitle === "string" ? parsed.titleSubtitle : undefined,
            );
          }
        } catch {
          // fall through to raw text
        }
      }
      if (!openingText) {
        openingText = raw;
      }
      if (openingText && !titleUpdated) {
        try {
          const subResult = await generateText({
            model,
            system: "Gib ausschließlich einen kurzen deutschen Buch-Untertitel (2-5 Wörter, keine Anführungszeichen, kein Punkt) zurück.",
            prompt: `Szenentitel: "${session.title}"\nEröffnung:\n${openingText}\n\nKurzer passender Untertitel:`,
          });
          applyOpeningMeta(undefined, subResult.text);
        } catch {
          // optional subtitle best-effort
        }
      }
    }

    if (openingText) {
      session.messages.push({
        id: crypto.randomUUID(),
        kind: "narrator",
        speakerId: gm?.id,
        speakerName: gm?.name || "Spielleiter",
        content: openingText,
        createdAt: now(),
      });
    }
  } catch {
    // Fallback static opening if model/API key is not ready
    if (currentLocation) {
      session.messages.push({
        id: crypto.randomUUID(),
        kind: "narrator",
        speakerId: gm?.id,
        speakerName: gm?.name || "Spielleiter",
        content: `${currentLocation.name}: ${currentLocation.description || "Die Szene beginnt."}`,
        createdAt: now(),
      });
    }
  }

  // Optional initial character greetings if defined on the character sheet
  for (const char of allPresent) {
    if (!char.greeting?.trim()) continue;
    session.messages.push({
      id: crypto.randomUUID(),
      kind: "character",
      speakerId: char.id,
      speakerName: char.name,
      portraitFile: char.portraitFile,
      content: expandMacros(char.greeting.trim(), { userName: persona?.name, charName: char.name, vars: session.variables }),
      createdAt: now(),
    });
  }

  return saveSession(session);
}
