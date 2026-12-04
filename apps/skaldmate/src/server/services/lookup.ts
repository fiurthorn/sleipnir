/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { getCharacter, getGameMaster, getLocation, getPersona, getScene, getSession, initSkaldStorage } from "./storage.ts";

export type SkaldDomain = "scene" | "character" | "gamemaster" | "persona" | "location" | "session";

export interface SkaldLookupMatch {
  domain: SkaldDomain;
  id: string;
  location: string;
  title?: string;
  content: unknown;
}

export interface SkaldLookupResult {
  queryId: string;
  found: boolean;
  matchCount: number;
  matches: SkaldLookupMatch[];
}

interface SkaldDomainSpec {
  domain: SkaldDomain;
  folder: string;
  load: (id: string) => Promise<unknown | null>;
}

const SKALD_DOMAIN_SPECS: readonly SkaldDomainSpec[] = [
  { domain: "scene", folder: "scenes", load: getScene },
  { domain: "character", folder: "characters", load: getCharacter },
  { domain: "gamemaster", folder: "gamemasters", load: getGameMaster },
  { domain: "persona", folder: "personas", load: getPersona },
  { domain: "location", folder: "locations", load: getLocation },
  { domain: "session", folder: "sessions", load: getSession },
];

function extractTitle(entity: unknown): string | undefined {
  if (typeof entity !== "object" || entity === null) return undefined;
  const record = entity as Record<string, unknown>;
  if (typeof record.name === "string" && record.name.trim()) return record.name;
  if (typeof record.title === "string" && record.title.trim()) return record.title;
  return undefined;
}

/**
 * Resolves any Skaldmate ID across all entity domains (scenes, characters, gamemasters,
 * personas, locations, sessions) and returns its domain, storage location, and full content.
 */
export async function resolveSkaldId(rawId: string): Promise<SkaldLookupResult> {
  const queryId = rawId.trim();
  if (!queryId) {
    throw new Error("ID darf nicht leer sein");
  }

  await initSkaldStorage();

  const resolved = await Promise.all(
    SKALD_DOMAIN_SPECS.map(async (spec): Promise<SkaldLookupMatch | null> => {
      const entity = await spec.load(queryId);
      if (!entity) return null;
      return {
        domain: spec.domain,
        id: queryId,
        location: `${spec.folder}/${queryId}`,
        title: extractTitle(entity),
        content: entity,
      };
    }),
  );

  const matches = resolved.filter((m): m is SkaldLookupMatch => m !== null);

  return {
    queryId,
    found: matches.length > 0,
    matchCount: matches.length,
    matches,
  };
}
