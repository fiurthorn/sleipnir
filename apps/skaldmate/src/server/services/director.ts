/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { expandMacros } from "./macros.ts";
import { getGameMaster, getPersona, listCharacters, listLocations, saveSession } from "./storage.ts";
import type { Character, Location, SessionMessage, StorySession } from "./types.ts";
import { generateCharacterReply, runGameMasterDirector } from "./director/agents.ts";
import { compressSessionHistoryIfNeeded, getDirectlyConnectedLocations, resolveLocationChain } from "./director/history.ts";
import { buildContextHeader } from "./director/prompts.ts";
import {
  appendGmNotes,
  extractGmOnlyBlocks,
  mergeSessionCharacters,
  mergeSessionLocations,
  spawnSessionCharactersFromTexts,
  spawnSessionLocationsFromTexts,
} from "./director/spawning.ts";

export { DEFAULT_TONE_AND_WORLD_PROMPT, resolveTextModel } from "./director/model.ts";
export { buildSessionPromptPreview } from "./director/prompts.ts";
export { initializeSceneSession } from "./director/session_init.ts";
export { extractGmOnlyBlocks, parseRandomCharacterDirective } from "./director/spawning.ts";

/**
 * Executes a full group-chat turn: optional user message, Game Master orchestration
 * (supporting location transitions, party + location residents, and spontaneous extras),
 * and replies from the selected characters.
 */
export async function runStoryTurn(options: {
  session: StorySession;
  userMessage?: string;
  forceCharacterId?: string;
}): Promise<{ session: StorySession; addedMessages: SessionMessage[] }> {
  const session: StorySession = {
    ...options.session,
    variables: { ...(options.session.variables || {}) },
    sessionCharacters: [...(options.session.sessionCharacters || [])],
    sessionLocations: [...(options.session.sessionLocations || [])],
    messages: [...options.session.messages],
  };

  const [globalLocations, persona, gm, allCharacters] = await Promise.all([
    listLocations(),
    session.personaId ? getPersona(session.personaId) : Promise.resolve(null),
    getGameMaster(session.gameMasterId),
    listCharacters(),
  ]);
  let allLocations = mergeSessionLocations(globalLocations, session);

  let locationChain = resolveLocationChain(session.locationId, allLocations);
  let currentLocation = locationChain[locationChain.length - 1] ?? null;

  const basePartyCharacters = allCharacters.filter((c) => session.characterIds.includes(c.id));
  const getResidentsFor = (loc: Location | null): Character[] => {
    if (!loc || !Array.isArray(loc.residentIds)) return [];
    const partySet = new Set(session.characterIds);
    return allCharacters.filter((c) => loc.residentIds.includes(c.id) && !partySet.has(c.id));
  };

  let { partyCharacters, residentCharacters } = mergeSessionCharacters(
    session,
    currentLocation,
    basePartyCharacters,
    getResidentsFor(currentLocation),
  );
  let allPresent = [...partyCharacters, ...residentCharacters];

  const addedMessages: SessionMessage[] = [];
  const now = () => new Date().toISOString();

  const rawUserText = (options.userMessage ?? "").trim();
  const [spawnedLocUserText] = rawUserText
    ? await spawnSessionLocationsFromTexts({
      session,
      texts: [rawUserText],
      parentLocationId: currentLocation?.id,
      locationChain,
      sceneToneContext: session.sceneState || "",
      existingNames: allLocations.map((l) => l.name),
      modelId: gm?.modelId || session.modelId,
    })
    : [""];
  if (spawnedLocUserText !== rawUserText) {
    allLocations = mergeSessionLocations(globalLocations, session);
  }
  const [spawnedUserText] = spawnedLocUserText
    ? await spawnSessionCharactersFromTexts({
      session,
      texts: [spawnedLocUserText],
      locationId: undefined,
      locationChain,
      sceneToneContext: session.sceneState || "",
      existingNames: [...allPresent, ...(session.sessionCharacters || [])].map((c) => c.name),
      modelId: gm?.modelId || session.modelId,
    })
    : [""];
  if (spawnedUserText !== spawnedLocUserText) {
    const mergedUser = mergeSessionCharacters(
      session,
      currentLocation,
      basePartyCharacters,
      getResidentsFor(currentLocation),
    );
    partyCharacters = mergedUser.partyCharacters;
    residentCharacters = mergedUser.residentCharacters;
    allPresent = [...partyCharacters, ...residentCharacters];
  }
  const expandedUserText = spawnedUserText ? expandMacros(spawnedUserText, { userName: persona?.name, vars: session.variables }) : "";
  const { visibleText: cleanUserText, gmBlocks: userGmBlocks } = extractGmOnlyBlocks(expandedUserText);
  appendGmNotes(session, userGmBlocks);
  const userDirectiveText = [cleanUserText, ...userGmBlocks].filter(Boolean).join("\n\n");
  if (cleanUserText) {
    const userMsg: SessionMessage = {
      id: crypto.randomUUID(),
      kind: "user",
      speakerId: persona?.id,
      speakerName: persona?.name || "Du",
      portraitFile: persona?.portraitFile,
      content: cleanUserText,
      createdAt: now(),
    };
    session.messages.push(userMsg);
    addedMessages.push(userMsg);
  }

  // Direct nudge for a specific character (party or current location resident)
  if (options.forceCharacterId) {
    const target = allPresent.find((c) => c.id === options.forceCharacterId);
    if (!target) {
      throw new Error("Ausgewählter Charakter ist aktuell nicht anwesend.");
    }
    const reply = await generateCharacterReply(
      target,
      session,
      locationChain,
      allLocations,
      persona,
      partyCharacters,
      residentCharacters,
    );
    if (reply) {
      const msg: SessionMessage = {
        id: crypto.randomUUID(),
        kind: "character",
        speakerId: target.id,
        speakerName: target.name,
        portraitFile: target.portraitFile,
        content: reply,
        createdAt: now(),
      };
      session.messages.push(msg);
      addedMessages.push(msg);
    }
    const saved = await saveSession(session);
    return { session: saved, addedMessages };
  }

  // Autonomous Game Master orchestration
  const plan = await runGameMasterDirector(
    gm,
    session,
    locationChain,
    allLocations,
    persona,
    partyCharacters,
    residentCharacters,
    userDirectiveText,
  );

  // Apply inventory, story time & GM notes updates before character replies so characters see updated state
  const isReturnStone = (item: string) => /^rückreisestein\b/i.test(item.trim());
  let contextDirty = false;
  if (typeof plan.storyTimeUpdate === "string" && plan.storyTimeUpdate.trim()) {
    const nextTime = plan.storyTimeUpdate.trim();
    if (nextTime !== (session.storyTime || "").trim()) {
      session.storyTime = nextTime;
      contextDirty = true;
    }
  }
  let removedReturnStone = false;
  if (Array.isArray(plan.inventoryAdd) || Array.isArray(plan.inventoryRemove)) {
    const nextInv = [...(session.inventory ?? [])];
    for (const rawAdd of plan.inventoryAdd ?? []) {
      const item = rawAdd.trim();
      if (item && !nextInv.some((x) => x.toLowerCase() === item.toLowerCase())) {
        nextInv.push(item);
        contextDirty = true;
      }
    }
    for (const rawRem of plan.inventoryRemove ?? []) {
      const remLower = rawRem.trim().toLowerCase();
      if (!remLower) continue;
      if (isReturnStone(remLower)) removedReturnStone = true;
      const idx = nextInv.findIndex((x) => x.toLowerCase() === remLower || (isReturnStone(remLower) && isReturnStone(x)));
      if (idx !== -1) {
        nextInv.splice(idx, 1);
        contextDirty = true;
      }
    }
    session.inventory = nextInv;
  }
  if (typeof plan.gmNotesUpdate === "string" && plan.gmNotesUpdate.trim()) {
    session.gmNotes = plan.gmNotesUpdate.trim();
  }

  // If the GM removed the Return Stone without explicitly setting nextLocationId, return automatically
  const portalReturnId = session.variables["portal_return_location_id"];
  if (removedReturnStone && portalReturnId && !plan.nextLocationId) {
    plan.nextLocationId = portalReturnId;
  }

  // Helper for separate Game Master protocol entries (read aloud by GM voice)
  const pushNarratorNote = (content: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    const msg: SessionMessage = {
      id: crypto.randomUUID(),
      kind: "narrator",
      speakerId: gm?.id,
      speakerName: gm?.name || "Spielleiter",
      content: trimmed,
      createdAt: now(),
    };
    session.messages.push(msg);
    addedMessages.push(msg);
  };

  // Apply location transition if Game Master decided the party moved, or create a spontaneous location if allowed
  const allowLocations = session.allowLocations ?? (gm?.allowLocations !== false);
  if (allowLocations && !plan.nextLocationId && plan.newLocation?.name?.trim()) {
    const requestedName = plan.newLocation.name.trim();
    const existingLoc = allLocations.find((l) => l.name.trim().toLowerCase() === requestedName.toLowerCase());
    if (existingLoc) {
      plan.nextLocationId = existingLoc.id;
    } else {
      if (!Array.isArray(session.sessionLocations)) {
        session.sessionLocations = [];
      }
      const createdLoc: Location = {
        id: `loc_session_${crypto.randomUUID().slice(0, 8)}`,
        name: requestedName,
        parentId: plan.newLocation.parentId || session.locationId || undefined,
        residentIds: [],
        connectedLocationIds: session.locationId ? [session.locationId] : [],
        description: plan.newLocation.description ?? "",
        atmosphere: plan.newLocation.atmosphere ?? "",
        details: "",
        openingMessage: "",
        defaultSceneState: "",
        imagePrompt: "",
        mapPrompt: "",
        updatedAt: now(),
      };
      session.sessionLocations.push(createdLoc);
      allLocations = mergeSessionLocations(globalLocations, session);
      plan.nextLocationId = createdLoc.id;
    }
  }

  let locationTransitionNote = "";
  let spawnedCharactersNote = "";
  if (plan.nextLocationId && plan.nextLocationId !== session.locationId) {
    const prevLocation = currentLocation;
    const nextLocation = allLocations.find((l) => l.id === plan.nextLocationId) ?? null;

    if (portalReturnId && plan.nextLocationId === portalReturnId) {
      // Consuming the Return Stone removes it from inventory and clears the return marker
      const cleaned = (session.inventory ?? []).filter((item) => !isReturnStone(item));
      if (cleaned.length !== (session.inventory ?? []).length) {
        session.inventory = cleaned;
      }
      delete session.variables["portal_return_location_id"];
      delete session.variables["portal_return_location_name"];
    } else if (
      prevLocation &&
      nextLocation &&
      getDirectlyConnectedLocations(prevLocation, allLocations).some((entry) => entry.location.id === nextLocation.id && entry.isPortal)
    ) {
      // Travelling through a portal grants a one-use Return Stone back to the origin
      session.variables["portal_return_location_id"] = prevLocation.id;
      session.variables["portal_return_location_name"] = prevLocation.name;
      const withoutOldStone = (session.inventory ?? []).filter((item) => !isReturnStone(item));
      session.inventory = [...withoutOldStone, `Rückreisestein (→ ${prevLocation.name})`];
    }

    session.locationId = plan.nextLocationId;
    locationChain = resolveLocationChain(session.locationId, allLocations);
    currentLocation = locationChain[locationChain.length - 1] ?? null;

    if (currentLocation) {
      const atmo = currentLocation.atmosphere?.trim();
      locationTransitionNote = atmo ? `Ortswechsel: ${currentLocation.name}. ${atmo}` : `Ortswechsel: ${currentLocation.name}.`;
    }

    if (currentLocation && !session.variables[`spawned_loc_${currentLocation.id}`]) {
      const beforeIds = new Set((session.sessionCharacters ?? []).map((c) => c.id));
      await spawnSessionCharactersFromTexts({
        session,
        texts: [currentLocation.description, currentLocation.openingMessage, currentLocation.mapPrompt],
        locationId: currentLocation.id,
        locationChain,
        sceneToneContext: session.sceneState || "",
        existingNames: [...allPresent, ...(session.sessionCharacters || [])].map((c) => c.name),
        modelId: gm?.modelId || session.modelId,
      });
      session.variables[`spawned_loc_${currentLocation.id}`] = "1";
      const newlySpawned = (session.sessionCharacters ?? []).filter((c) => !beforeIds.has(c.id));
      if (newlySpawned.length > 0) {
        const labels = newlySpawned.map((c) => c.role ? `${c.name} (${c.role})` : c.name);
        spawnedCharactersNote = `Anwesend am neuen Ort: ${labels.join(", ")}.`;
      }
    }

    const mergedAfterMove = mergeSessionCharacters(
      session,
      currentLocation,
      basePartyCharacters,
      getResidentsFor(currentLocation),
    );
    partyCharacters = mergedAfterMove.partyCharacters;
    residentCharacters = mergedAfterMove.residentCharacters;
    allPresent = [...partyCharacters, ...residentCharacters];
    contextDirty = true;
  }
  if (contextDirty || !session.resolvedContext) {
    session.resolvedContext = expandMacros(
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
  }

  if (locationTransitionNote) {
    pushNarratorNote(locationTransitionNote);
  }
  if (spawnedCharactersNote) {
    pushNarratorNote(spawnedCharactersNote);
  }

  if (plan.narrationBefore?.trim()) {
    pushNarratorNote(plan.narrationBefore);
  }

  for (const speakerId of plan.speakers) {
    const char = allPresent.find((c) => c.id === speakerId);
    if (!char) continue;
    const reply = await generateCharacterReply(
      char,
      session,
      locationChain,
      allLocations,
      persona,
      partyCharacters,
      residentCharacters,
    );
    if (!reply) continue;
    const charMsg: SessionMessage = {
      id: crypto.randomUUID(),
      kind: "character",
      speakerId: char.id,
      speakerName: char.name,
      portraitFile: char.portraitFile,
      content: reply,
      createdAt: now(),
    };
    session.messages.push(charMsg);
    addedMessages.push(charMsg);
  }

  for (const extra of plan.extras) {
    const speakerLabel = extra.role ? `${extra.name} (${extra.role})` : extra.name;
    const alreadyAppeared = session.messages.some(
      (m) => m.speakerName === speakerLabel || m.speakerName === extra.name,
    );
    if (!alreadyAppeared) {
      pushNarratorNote(`Neu in der Szene: ${speakerLabel}.`);
    }
    const extraMsg: SessionMessage = {
      id: crypto.randomUUID(),
      kind: "character",
      speakerName: speakerLabel,
      content: extra.dialogue,
      createdAt: now(),
    };
    session.messages.push(extraMsg);
    addedMessages.push(extraMsg);
  }

  if (plan.narrationAfter?.trim()) {
    pushNarratorNote(plan.narrationAfter);
  }

  if (plan.sceneStateUpdate?.trim()) {
    const prevSceneState = (session.sceneState || "").trim();
    const nextSceneState = plan.sceneStateUpdate.trim();
    session.sceneState = nextSceneState;
    if (nextSceneState !== prevSceneState) {
      pushNarratorNote(`Szenenzustand: ${nextSceneState}`);
    }
    session.resolvedContext = expandMacros(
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
  }

  await compressSessionHistoryIfNeeded(session, {
    modelId: gm?.modelId || session.modelId,
    personaName: persona?.name,
    gmName: gm?.name,
  });

  const saved = await saveSession(session);
  return { session: saved, addedMessages };
}
