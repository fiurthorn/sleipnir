/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, Output } from "ai";
import { z } from "zod";
import { getAvailableModels, loadProviderConfig } from "./config.ts";
import { expandMacros } from "./macros.ts";
import { getGameMaster, getPersona, listCharacters, listLocations, saveSession } from "./storage.ts";
import type { Character, GameMaster, Location, Persona, SessionCharacter, SessionMessage, StorySession } from "./types.ts";

export const DEFAULT_TONE_AND_WORLD_PROMPT = [
  "TONALITÄT & FIGURENZEICHNUNG (WICHTIG):",
  "- Auch in düsteren Settings (z. B. Dark Fantasy, Noir, Mystery) bleiben Figuren moralisch grau bis mittelgrau: vielschichtig, menschlich nachvollziehbar, mit inneren Konflikten, Würde oder leisen Zwischentönen – niemals eindimensional tiefschwarz, grundlos grausam oder stumpf nihilistisch.",
  "- Dunkle, harte oder symbolische Begriffe (z. B. Schatten, Abgrund, Blut, Kälte, Dämonen, Schuld) sind primär als Metapher, Allegorie oder atmosphärisches Bild gemeint – nicht als Einladung zu wörtlicher Grausamkeit, Schock-Effekten oder Zynismus.",
  "- Halte Konflikte, Dialoge und Beschreibungen geerdet, charaktergetrieben und erzählerisch maßvoll.",
].join("\n");

const sceneOpeningSchema = z.object({
  opening: z.string().min(1).describe("Stimmungsvolle Eröffnungs-Erzählung in 3-5 Sätzen auf Deutsch"),
  initialPlot: z.string().optional().describe(
    "Geheimer Einstiegs-Plot / roter Faden für den Spielleiter-Merkzettel (1-3 Sätze, für Charaktere unsichtbar)",
  ),
  titleSubtitle: z.string().optional().describe(
    "Kurzer, stimmungsvoller Buch-Untertitel passend zum Einstiegs-Plot (2-5 Wörter, ohne den Basistitel zu wiederholen)",
  ),
});

const directorExtraSchema = z.object({
  name: z.string().min(1).describe("Kurzer Name oder Bezeichnung (z. B. 'Gast am Nebentisch', 'Kellnerin')"),
  role: z.string().optional().describe("Optionale kurze Rolle"),
  dialogue: z.string().min(1).describe("Kurze Reaktion/Dialog des Statisten in der Szene"),
});

const directorPlanSchema = z.object({
  narrationBefore: z
    .string()
    .optional()
    .describe(
      "Optionaler kurzer Erzähler-/Umgebungseinschub vor den Charakter-Antworten (nur Umgebung/Atmosphäre, KEINE Dialoge oder Handlungen von Spieler oder Charakteren)",
    ),
  speakers: z
    .array(z.string())
    .default([])
    .describe("Liste der exakten IDs der anwesenden Charaktere, die in diesem Zug wirklich reagieren sollten (0 bis 3 IDs)"),
  extras: z
    .array(directorExtraSchema)
    .max(2)
    .default([])
    .describe("Optionale spontane Statisten/Gäste (0 bis 2), die nur situativ am aktuellen Ort auftreten"),
  narrationAfter: z
    .string()
    .optional()
    .describe(
      "Optionaler kurzer Abschluss-Hinweis des Spielleiters falls die Szene sich danach weiterentwickelt (nur Umgebung/Atmosphäre, KEINE Dialoge oder Handlungen von Spieler oder Charakteren)",
    ),
  nextLocationId: z
    .string()
    .optional()
    .describe("Exakte ID eines anderen bekannten Ortes, falls die Reisegruppe in diesem Zug den Ort wechselt"),
  newLocation: z
    .object({
      name: z.string().min(1).describe("Name des neu entstehenden Schauplatzes"),
      description: z.string().default("").describe("Kurze Beschreibung des Ortes (1-2 Sätze)"),
      atmosphere: z.string().default("").describe("Stimmung und Licht/Klang vor Ort"),
      parentId: z.string().optional().describe("Optionale ID eines bekannten übergeordneten Ortes"),
    })
    .optional()
    .describe("Nur setzen, wenn die Gruppe einen völlig neuen, noch nicht bekannten Ort betritt und spontane Orte erlaubt sind"),
  storyTimeUpdate: z
    .string()
    .optional()
    .describe(
      "Aktualisierte In-Game-Spielzeit / Tageszeit nach den Aktionen dieses Zuges (z. B. 'Tag 214, 08:30 (Morgen)'), falls Zeit vergangen ist",
    ),
  sceneStateUpdate: z
    .string()
    .optional()
    .describe("Optionaler aktualisierter kompakter Szenenzustand (1-2 Sätze), nur wenn sich etwas Wesentliches geändert hat"),
  inventoryAdd: z
    .array(z.string())
    .optional()
    .describe("Optionale neue Gegenstände für Tasche/Gepäck des Spielers (z. B. gefundene oder übergebene Items)"),
  inventoryRemove: z
    .array(z.string())
    .optional()
    .describe("Optionale Gegenstände, die aus Tasche/Gepäck entfernt werden (verbraucht, abgegeben, verloren)"),
  gmNotesUpdate: z
    .string()
    .optional()
    .describe("Optionaler aktualisierter geheimer Spielleiter-Merkzettel (offene Plot-Fäden, versteckte Hinweise, spätere Konsequenzen)"),
});

export function resolveTextModel(requestedModelId?: string) {
  const providers = loadProviderConfig();
  const textModels = getAvailableModels().filter((m) => m.type === "text");
  if (textModels.length === 0) {
    throw new Error("Keine Text-Modelle mit gültigem API-Key konfiguriert.");
  }

  const chosen = requestedModelId ? textModels.find((m) => m.id === requestedModelId) : textModels[0];

  const target = chosen ?? textModels[0];
  const [providerId, ...rest] = target.id.split(":");
  const rawModelId = rest.join(":");
  const provider = providers.find((p) => p.id === providerId);
  if (!provider || !provider.apiKey) {
    throw new Error(`Provider '${providerId}' nicht bereit.`);
  }

  const veniceFetch: typeof fetch | undefined = provider.id === "venice"
    ? (input, init) => {
      if (typeof init?.body === "string") {
        try {
          const parsed = JSON.parse(init.body) as Record<string, unknown>;
          const hasTools = Array.isArray(parsed.tools) && parsed.tools.length > 0;
          if (hasTools && !parsed.tool_choice) {
            parsed.tool_choice = "auto";
          }
          parsed.venice_parameters = {
            ...(typeof parsed.venice_parameters === "object" && parsed.venice_parameters !== null
              ? parsed.venice_parameters as Record<string, unknown>
              : {}),
            include_venice_system_prompt: false,
          };
          return fetch(input, { ...init, body: JSON.stringify(parsed) });
        } catch {
          // Fallback auf unveränderten Body
        }
      }
      return fetch(input, init);
    }
    : undefined;

  const client = createOpenAICompatible({
    name: provider.id,
    baseURL: provider.baseUrl,
    apiKey: provider.apiKey,
    fetch: veniceFetch,
    headers: {
      "HTTP-Referer": "https://sleipnir.local",
      "X-Title": "Sleipnir Skaldmate",
    },
  });

  return client.chatModel(rawModelId);
}

function formatMessagesList(messages: SessionMessage[]): string {
  return messages
    .map((m) => {
      if (m.kind === "image") return `[Szene-Bild: ${m.imagePrompt ?? ""}]`;
      return `${m.speakerName}: ${m.content}`;
    })
    .join("\n");
}

function formatHistoryForPrompt(session: StorySession, keepRecent = 12): string {
  const startIdx = Math.max(session.compressedUntilIndex, Math.max(0, session.messages.length - keepRecent));
  const recent = session.messages.slice(startIdx);
  const blocks: string[] = [];

  if (session.compressedSummary.trim()) {
    blocks.push(`KOMPRIMIERTE VORGESCHICHTE:\n${session.compressedSummary.trim()}`);
  }

  if (recent.length > 0) {
    blocks.push(`AKTUELLER VERLAUF:\n${formatMessagesList(recent)}`);
  } else if (blocks.length === 0) {
    blocks.push("(Noch keine Nachrichten in dieser Szene.)");
  }

  return blocks.join("\n\n");
}

function formatMessagesForCompression(
  messages: SessionMessage[],
  personaName?: string,
): string {
  return messages
    .map((m) => {
      if (m.kind === "image") return `[Szene-Bild: ${m.imagePrompt ?? ""}]`;
      if (m.kind === "narrator") return `[Erzähler]: ${m.content}`;
      if (m.kind === "user" && personaName) return `${personaName}: ${m.content}`;
      return `${m.speakerName}: ${m.content}`;
    })
    .join("\n");
}

async function compressSessionHistoryIfNeeded(
  session: StorySession,
  options?: {
    modelId?: string;
    personaName?: string;
    gmName?: string;
  },
): Promise<void> {
  const keepRecent = 10;
  const triggerThreshold = 16;
  const uncompressedCount = session.messages.length - session.compressedUntilIndex;

  if (uncompressedCount <= triggerThreshold) return;

  const compressEnd = session.messages.length - keepRecent;
  if (compressEnd <= session.compressedUntilIndex) return;

  const chunk = session.messages.slice(session.compressedUntilIndex, compressEnd);
  if (chunk.length === 0) return;

  const personaName = options?.personaName?.trim();
  const gmName = options?.gmName?.trim();

  try {
    const model = resolveTextModel(options?.modelId);
    const roleHint = [
      personaName
        ? `Protagonist (Spieler-Persönlichkeit): "${personaName}". Nutze diesen Namen für den Spieler/Protagonisten (nicht "Du" und niemals den Erzählernamen).`
        : "",
      gmName
        ? `WICHTIG: "${gmName}" ist ausschließlich der Name des Erzählers/Spielleiters, KEINE Figur in der Geschichte — verwende "${gmName}" niemals als Namen für den Protagonisten oder eine andere Figur.`
        : "",
    ].filter(Boolean).join("\n");

    const prompt = [
      roleHint,
      session.compressedSummary ? `Bisherige Zusammenfassung:\n${session.compressedSummary}` : "",
      `Neue Abschnitte, die integriert werden sollen:\n${formatMessagesForCompression(chunk, personaName)}`,
      "Fasse die gesamte Vorgeschichte kompakt, faktentreu und chronologisch in maximal 6 Sätzen zusammen (wichtige Handlungen, Entscheidungen, Stimmungen, neue Fakten). Keine Meta-Kommentare.",
    ]
      .filter(Boolean)
      .join("\n\n");

    const result = await generateText({
      model,
      system: "Du bist ein präziser Chronist. Verdichte Rollenspiel-Verläufe verlustarm zu einer kompakten Vorgeschichte.",
      prompt,
    });

    if (result.text.trim()) {
      session.compressedSummary = result.text.trim();
      session.compressedUntilIndex = compressEnd;
    }
  } catch {
    // Compression failure must never block the active story turn
  }
}

function resolveLocationChain(locationId: string, allLocations: Location[]): Location[] {
  const byId = new Map(allLocations.map((l) => [l.id, l]));
  const chain: Location[] = [];
  const visited = new Set<string>();
  let current = byId.get(locationId);

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    chain.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain;
}

function getDirectlyConnectedLocations(
  currentLocation: Location,
  allLocations: Location[],
): { location: Location; isPortal: boolean }[] {
  const parentId = currentLocation.parentId || "";
  const portalSet = new Set(currentLocation.connectedLocationIds || []);
  const seen = new Set<string>([currentLocation.id]);
  const connected: { location: Location; isPortal: boolean }[] = [];

  for (const loc of allLocations) {
    if (seen.has(loc.id)) continue;
    const isParent = Boolean(parentId) && loc.id === parentId;
    const isChild = loc.parentId === currentLocation.id;
    const isSibling = (loc.parentId || "") === parentId;
    const isPortal = portalSet.has(loc.id);
    if (isParent || isChild || isSibling || isPortal) {
      seen.add(loc.id);
      connected.push({ location: loc, isPortal: isPortal && !isParent && !isChild && !isSibling });
    }
  }
  return connected;
}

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

function mergeSessionCharacters(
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

function replaceRemainingRandomCharMacros(text: string, charsForScope: SessionCharacter[]): string {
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

function appendGmNotes(session: StorySession, blocks: string[]): void {
  const existing = (session.gmNotes ?? "").trim();
  const additions = blocks
    .map((b) => b.trim())
    .filter((b) => b.length > 0 && !existing.includes(b));
  if (additions.length === 0) return;
  session.gmNotes = [existing, ...additions].filter(Boolean).join("\n\n");
}

async function spawnSessionCharactersFromTexts(options: {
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

function mergeSessionLocations(globalLocations: Location[], session: StorySession): Location[] {
  const sessionLocs = Array.isArray(session.sessionLocations) ? session.sessionLocations : [];
  if (sessionLocs.length === 0) return globalLocations;
  const seen = new Set(globalLocations.map((l) => l.id));
  return [...globalLocations, ...sessionLocs.filter((l) => !seen.has(l.id))];
}

function replaceRemainingRandomLocMacros(text: string, sessionLocs: Location[]): string {
  if (!text || !RANDOM_LOC_MACRO_RE.test(text)) return text;
  RANDOM_LOC_MACRO_RE.lastIndex = 0;
  const summary = sessionLocs.map((l) => l.name).join(", ");
  return text.replace(RANDOM_LOC_MACRO_RE, () => summary || "unbekannter Ort");
}

async function spawnSessionLocationsFromTexts(options: {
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

function buildContextHeader(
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

function detectMentionedCharacters(text: string, characters: Character[]): string[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  return characters
    .filter((c) => {
      const nameLower = c.name.toLowerCase();
      return lower.includes(`@${nameLower}`) || lower.includes(nameLower);
    })
    .map((c) => c.id);
}

function stripNullishValues(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    return value.map((item) => stripNullishValues(item)).filter((item) => item !== undefined);
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const cleaned = stripNullishValues(v);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    return out;
  }
  return value;
}

async function runGameMasterDirector(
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

async function generateCharacterReply(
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
