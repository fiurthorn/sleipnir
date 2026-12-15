/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { generateText, Output } from "ai";
import { z } from "zod";
import type { Character, Location, SessionCharacter, StorySession } from "../types.ts";
import { DEFAULT_TONE_AND_WORLD_PROMPT, resolveTextModel } from "./model.ts";

const RANDOM_CHAR_MACRO_RE = /\{\{\s*(random_characters?)(?:\s*:\s*([^}]+?))?\s*\}\}/gi;

const generatedCharacterItemSchema = z.object({
  name: z.string().min(1).describe("Passender Vor-/Spitzname (falls im Auftrag vorgegeben, exakt diesen verwenden)"),
  role: z.string().min(1).describe("Kurze Rolle oder Funktion in der Szene (z. B. 'Neugierige Höhlenkoboldin')"),
  appearance: z.string().min(1).describe("Kompaktes Aussehen: Haarfarbe, Größe/Statur, Kleidung, markantes Merkmal"),
  personality: z.string().min(1).describe("Charakterzüge, Motivation und Verhalten passend zum Szenen-Charakter"),
  speechStyle: z.string().optional().describe("Typische Ausdrucksweise / Tonfall"),
  voiceGender: z.enum(["female", "male", ""]).default(""),
});

const generatedCharacterBatchSchema = z.object({
  characters: z.array(generatedCharacterItemSchema).min(1),
});

export function parseRandomCharacterDirective(
  isPlural: boolean,
  rawArg = "",
): { count: number; hint: string } {
  const arg = rawArg.trim();
  const clampCount = (n: number) => Math.max(1, Math.min(5, Math.floor(n)));
  if (!arg) {
    return { count: isPlural ? 2 : 1, hint: "" };
  }

  const rangeMatch = arg.match(/^(\d+)\s*(?:-|to|\.\.)\s*(\d+)(?:\s*[,;:]\s*(.*))?$/i);
  if (rangeMatch) {
    const a = clampCount(Number(rangeMatch[1]));
    const b = clampCount(Number(rangeMatch[2]));
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    const count = Math.floor(Math.random() * (high - low + 1)) + low;
    return { count, hint: (rangeMatch[3] ?? "").trim() };
  }

  const singleMatch = arg.match(/^(\d+)(?:\s*[,;:]\s*(.*))?$/);
  if (singleMatch) {
    return { count: clampCount(Number(singleMatch[1])), hint: (singleMatch[2] ?? "").trim() };
  }

  return { count: isPlural ? 2 : 1, hint: arg };
}

export function mergeSessionCharacters(
  session: StorySession,
  currentLocation: Location | null,
  partyCharacters: Character[],
  residentCharacters: Character[],
): { partyCharacters: Character[]; residentCharacters: Character[] } {
  const sessionChars = Array.isArray(session.sessionCharacters) ? session.sessionCharacters : [];
  if (sessionChars.length === 0) {
    return { partyCharacters, residentCharacters };
  }

  const partyIds = new Set(partyCharacters.map((c) => c.id));
  const residentIds = new Set(residentCharacters.map((c) => c.id));
  const mergedParty = [...partyCharacters];
  const mergedResidents = [...residentCharacters];

  for (const sc of sessionChars) {
    if (!sc.locationId) {
      if (!partyIds.has(sc.id)) {
        partyIds.add(sc.id);
        mergedParty.push(sc);
      }
      continue;
    }
    if (currentLocation && sc.locationId === currentLocation.id && !partyIds.has(sc.id) && !residentIds.has(sc.id)) {
      residentIds.add(sc.id);
      mergedResidents.push(sc);
    }
  }

  return { partyCharacters: mergedParty, residentCharacters: mergedResidents };
}

export function replaceRemainingRandomCharMacros(text: string, charsForScope: SessionCharacter[]): string {
  if (!text || !RANDOM_CHAR_MACRO_RE.test(text)) return text;
  RANDOM_CHAR_MACRO_RE.lastIndex = 0;
  const summary = charsForScope.map((c) => (c.role ? `${c.name} (${c.role})` : c.name)).join(", ");
  return text.replace(RANDOM_CHAR_MACRO_RE, () => summary || "unbekannte Person");
}

const GM_ONLY_START_RE = /\{\{\s*(?:sl|gm)\s*:/gi;

export function extractGmOnlyBlocks(text: string): { visibleText: string; gmBlocks: string[] } {
  if (!text) return { visibleText: text, gmBlocks: [] };
  const gmBlocks: string[] = [];
  let visible = "";
  let cursor = 0;

  GM_ONLY_START_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = GM_ONLY_START_RE.exec(text)) !== null) {
    const startIdx = match.index;
    if (startIdx < cursor) continue;

    let pos = startIdx + match[0].length;
    let depth = 1;
    while (pos < text.length && depth > 0) {
      if (text.startsWith("{{", pos)) {
        depth++;
        pos += 2;
      } else if (text.startsWith("}}", pos)) {
        depth--;
        pos += 2;
      } else {
        pos++;
      }
    }

    if (depth !== 0) {
      // Unclosed {{sl: ...}} -> keep looking after prefix
      continue;
    }

    visible += text.slice(cursor, startIdx);
    const inner = text.slice(startIdx + match[0].length, pos - 2).trim();
    if (inner) gmBlocks.push(inner);
    cursor = pos;
    GM_ONLY_START_RE.lastIndex = pos;
  }

  visible += text.slice(cursor);
  const visibleText = visible.replace(/\n{3,}/g, "\n\n").trim();
  return { visibleText, gmBlocks };
}

export function appendGmNotes(session: StorySession, blocks: string[]): void {
  const existing = (session.gmNotes ?? "").trim();
  const additions = blocks
    .map((b) => b.trim())
    .filter((b) => b.length > 0 && !existing.includes(b));
  if (additions.length === 0) return;
  session.gmNotes = [existing, ...additions].filter(Boolean).join("\n\n");
}

export async function spawnSessionCharactersFromTexts(options: {
  session: StorySession;
  texts: string[];
  locationId?: string;
  locationChain: Location[];
  sceneToneContext: string;
  existingNames: string[];
  modelId?: string;
}): Promise<string[]> {
  const { session, texts, locationId, locationChain, sceneToneContext, existingNames, modelId } = options;
  const directives: { fullMatch: string; count: number; hint: string }[] = [];

  for (const text of texts) {
    if (!text) continue;
    RANDOM_CHAR_MACRO_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = RANDOM_CHAR_MACRO_RE.exec(text)) !== null) {
      const isPlural = match[1].toLowerCase() === "random_characters";
      const parsed = parseRandomCharacterDirective(isPlural, match[2] ?? "");
      directives.push({ fullMatch: match[0], count: parsed.count, hint: parsed.hint });
    }
  }

  if (directives.length === 0) return texts;

  const totalCount = directives.reduce((sum, d) => sum + d.count, 0);
  const currentLocation = locationChain[locationChain.length - 1] ?? null;
  const locationContext = currentLocation
    ? `${currentLocation.name}: ${currentLocation.description} (Atmosphäre: ${currentLocation.atmosphere})`
    : "(Unbekannter Ort)";

  const directiveLines = directives.map((d, idx) => `${idx + 1}. Anzahl: ${d.count} | Vorgabe: ${d.hint || "passend zu Ort und Szene"}`).join("\n");

  const systemPrompt = [
    "Du erschaffst lebendige, kompakte Rollenspiel-Charaktere direkt aus einer Szene oder einem Ort heraus.",
    "Leite Aussehen (Haarfarbe, Größe/Statur, Kleidung) und Charakterzüge direkt aus dem Charakter der Szene/des Ortes ab.",
    "Halte jede Angabe prägnant (1-2 Sätze pro Feld), stimmig auf Deutsch, und respektiere explizite Namensvorgaben (z. B. 'Name=Trix').",
    DEFAULT_TONE_AND_WORLD_PROMPT,
  ].join("\n\n");

  const prompt = [
    `ORT: ${locationContext}`,
    sceneToneContext ? `SZENEN-KONTEXT / STIMMUNG:\n${sceneToneContext}` : "",
    existingNames.length > 0 ? `BEREITS ANWESENDE NAMEN (nicht doppelt vergeben): ${existingNames.join(", ")}` : "",
    `ERZEUGE GENAU ${totalCount} FIGUR(EN) IN DIESER REIHENFOLGE:\n${directiveLines}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  type GeneratedChar = z.infer<typeof generatedCharacterItemSchema>;
  let generated: GeneratedChar[] = [];

  try {
    const model = resolveTextModel(modelId);
    try {
      const result = await generateText({
        model,
        system: systemPrompt,
        output: Output.object({ schema: generatedCharacterBatchSchema }),
        prompt,
      });
      generated = result.output.characters ?? [];
    } catch {
      const fallback = await generateText({
        model,
        system: [
          systemPrompt,
          'FORMAT-REGEL: Antworte ausschließlich mit einem einzigen validen JSON-Objekt: {"characters": [{"name": string, "role": string, "appearance": string, "personality": string, "speechStyle": string, "voiceGender": "female" | "male" | ""}]}.',
        ].join("\n\n"),
        prompt,
      });
      const jsonMatch = fallback.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const checked = generatedCharacterBatchSchema.safeParse(parsed);
        if (checked.success) {
          generated = checked.data.characters;
        }
      }
    }
  } catch {
    // Fall back below so scene startup never fails
  }

  const now = new Date().toISOString();
  if (!Array.isArray(session.sessionCharacters)) {
    session.sessionCharacters = [];
  }

  let cursor = 0;
  const replacementsByDirective: string[] = [];

  for (const dir of directives) {
    const pickedForDirective: SessionCharacter[] = [];
    for (let i = 0; i < dir.count; i++) {
      const raw = generated[cursor++];
      const nameMatch = dir.hint.match(/name\s*=\s*([^,;]+)/i);
      const fallbackName = nameMatch?.[1]?.trim() || `Fremder ${session.sessionCharacters.length + 1}`;
      const name = raw?.name?.trim() || fallbackName;
      const role = raw?.role?.trim() || (dir.hint || "Anwesende Figur");
      const sc: SessionCharacter = {
        id: `sc-${crypto.randomUUID().slice(0, 8)}`,
        name,
        role,
        appearance: raw?.appearance?.trim() || "Unauffällige, zum Ort passende Erscheinung.",
        personality: raw?.personality?.trim() || "Geprägt von der Atmosphäre der Szene.",
        goals: "",
        speechStyle: raw?.speechStyle?.trim() || "natürlich und situationsbezogen",
        greeting: "",
        exampleDialogue: "",
        relationships: "",
        portraitPrompt: "",
        clan: "",
        tags: ["session-char"],
        inventory: [],
        voiceGender: raw?.voiceGender ?? "",
        locationId,
        updatedAt: now,
      };
      session.sessionCharacters.push(sc);
      pickedForDirective.push(sc);
    }
    replacementsByDirective.push(
      pickedForDirective.map((c) => `${c.name} (${c.role})`).join(", "),
    );
  }

  let replaceIdx = 0;
  return texts.map((text) => {
    if (!text) return text;
    RANDOM_CHAR_MACRO_RE.lastIndex = 0;
    return text.replace(RANDOM_CHAR_MACRO_RE, () => replacementsByDirective[replaceIdx++] ?? "unbekannte Person");
  });
}

const RANDOM_LOC_MACRO_RE = /\{\{\s*(random_locations?)(?:\s*:\s*([^}]+?))?\s*\}\}/gi;

const generatedLocationItemSchema = z.object({
  name: z.string().min(1).describe("Kurzer, stimmungsvoller Ortsname (bei 'Name=...' exakt diesen verwenden)"),
  description: z.string().min(1).describe("Kompakte Beschreibung des Ortes (1-3 Sätze, passend zum Szenario)"),
  atmosphere: z.string().min(1).describe("Stimmung / Licht / Gerüche (1 Satz)"),
  details: z.string().optional().describe("Wichtige Requisiten, Ausgänge oder Besonderheiten"),
  mapPrompt: z.string().optional().describe("Kurze englische Bild-Prompt-Skizze für den Raumaufbau"),
});

const generatedLocationBatchSchema = z.object({
  locations: z.array(generatedLocationItemSchema).min(1),
});

export function mergeSessionLocations(globalLocations: Location[], session: StorySession): Location[] {
  const sessionLocs = Array.isArray(session.sessionLocations) ? session.sessionLocations : [];
  if (sessionLocs.length === 0) return globalLocations;
  const seen = new Set(globalLocations.map((l) => l.id));
  return [...globalLocations, ...sessionLocs.filter((l) => !seen.has(l.id))];
}

export function replaceRemainingRandomLocMacros(text: string, sessionLocs: Location[]): string {
  if (!text || !RANDOM_LOC_MACRO_RE.test(text)) return text;
  RANDOM_LOC_MACRO_RE.lastIndex = 0;
  const summary = sessionLocs.map((l) => l.name).join(", ");
  return text.replace(RANDOM_LOC_MACRO_RE, () => summary || "unbekannter Ort");
}

export async function spawnSessionLocationsFromTexts(options: {
  session: StorySession;
  texts: string[];
  parentLocationId?: string;
  locationChain: Location[];
  sceneToneContext: string;
  existingNames: string[];
  modelId?: string;
}): Promise<string[]> {
  const { session, texts, parentLocationId, locationChain, sceneToneContext, existingNames, modelId } = options;
  const directives: { count: number; hint: string }[] = [];

  for (const text of texts) {
    if (!text) continue;
    RANDOM_LOC_MACRO_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = RANDOM_LOC_MACRO_RE.exec(text)) !== null) {
      const isPlural = match[1].toLowerCase() === "random_locations";
      directives.push(parseRandomCharacterDirective(isPlural, match[2] ?? ""));
    }
  }

  if (directives.length === 0) return texts;

  const totalCount = directives.reduce((sum, d) => sum + d.count, 0);
  const currentLocation = locationChain[locationChain.length - 1] ?? null;
  const parentContext = currentLocation
    ? `${currentLocation.name}: ${currentLocation.description} (Atmosphäre: ${currentLocation.atmosphere})`
    : "(Startort)";

  const directiveLines = directives.map((d, idx) => `${idx + 1}. Anzahl: ${d.count} | Vorgabe: ${d.hint || "passender Neben-/Zukunftsort"}`).join(
    "\n",
  );

  const systemPrompt = [
    "Du erschaffst stimmungsvolle, kompakte Orte/Schauplätze für eine laufende Rollenspiel-Session.",
    "Leite Aussehen, Atmosphäre und Details direkt aus dem übergeordneten Ort und dem Szenen-Charakter ab.",
    "Halte jedes Feld prägnant (1-2 Sätze) auf Deutsch und respektiere explizite Namensvorgaben (z. B. 'Name=Schmugglerkeller').",
    DEFAULT_TONE_AND_WORLD_PROMPT,
  ].join("\n\n");

  const prompt = [
    `ÜBERGEORDNETER ORT: ${parentContext}`,
    sceneToneContext ? `SZENEN-KONTEXT / STIMMUNG:\n${sceneToneContext}` : "",
    existingNames.length > 0 ? `BEREITS BEKANNTE ORTSNAMEN (nicht doppelt vergeben): ${existingNames.join(", ")}` : "",
    `ERZEUGE GENAU ${totalCount} ORT(E) IN DIESER REIHENFOLGE:\n${directiveLines}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  type GeneratedLoc = z.infer<typeof generatedLocationItemSchema>;
  let generated: GeneratedLoc[] = [];

  try {
    const model = resolveTextModel(modelId);
    try {
      const result = await generateText({
        model,
        system: systemPrompt,
        output: Output.object({ schema: generatedLocationBatchSchema }),
        prompt,
      });
      generated = result.output.locations ?? [];
    } catch {
      const fallback = await generateText({
        model,
        system: [
          systemPrompt,
          'FORMAT-REGEL: Antworte ausschließlich mit einem einzigen validen JSON-Objekt: {"locations": [{"name": string, "description": string, "atmosphere": string, "details": string, "mapPrompt": string}]}.',
        ].join("\n\n"),
        prompt,
      });
      const jsonMatch = fallback.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const checked = generatedLocationBatchSchema.safeParse(parsed);
        if (checked.success) {
          generated = checked.data.locations;
        }
      }
    }
  } catch {
    // Fall back below so session startup never fails
  }

  const now = new Date().toISOString();
  if (!Array.isArray(session.sessionLocations)) {
    session.sessionLocations = [];
  }

  let cursor = 0;
  const replacementsByDirective: string[] = [];

  for (const dir of directives) {
    const pickedForDirective: Location[] = [];
    for (let i = 0; i < dir.count; i++) {
      const raw = generated[cursor++];
      const nameMatch = dir.hint.match(/name\s*=\s*([^,;]+)/i);
      const fallbackName = nameMatch?.[1]?.trim() || `Nebenort ${session.sessionLocations.length + 1}`;
      const name = raw?.name?.trim() || fallbackName;
      const loc: Location = {
        id: `sloc-${crypto.randomUUID().slice(0, 8)}`,
        name,
        parentId: parentLocationId,
        description: raw?.description?.trim() || (dir.hint || "Ein geheimnisvoller, zur Szene passender Schauplatz."),
        atmosphere: raw?.atmosphere?.trim() || "Stimmungsvoll und passend zur Szene.",
        details: raw?.details?.trim() || "",
        openingMessage: "",
        defaultSceneState: "",
        imagePrompt: "",
        mapPrompt: raw?.mapPrompt?.trim() || "",
        residentIds: [],
        connectedLocationIds: [],
        updatedAt: now,
      };
      session.sessionLocations.push(loc);
      pickedForDirective.push(loc);
    }
    replacementsByDirective.push(pickedForDirective.map((l) => l.name).join(", "));
  }

  let replaceIdx = 0;
  return texts.map((text) => {
    if (!text) return text;
    RANDOM_LOC_MACRO_RE.lastIndex = 0;
    return text.replace(RANDOM_LOC_MACRO_RE, () => replacementsByDirective[replaceIdx++] ?? "unbekannter Ort");
  });
}
