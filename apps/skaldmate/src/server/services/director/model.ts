/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { z } from "zod";
import { getAvailableModels, loadProviderConfig } from "../config.ts";

export const DEFAULT_TONE_AND_WORLD_PROMPT = [
  "TONALITÄT & FIGURENZEICHNUNG (WICHTIG):",
  "- Auch in düsteren Settings (z. B. Dark Fantasy, Noir, Mystery) bleiben Figuren moralisch grau bis mittelgrau: vielschichtig, menschlich nachvollziehbar, mit inneren Konflikten, Würde oder leisen Zwischentönen – niemals eindimensional tiefschwarz, grundlos grausam oder stumpf nihilistisch.",
  "- Dunkle, harte oder symbolische Begriffe (z. B. Schatten, Abgrund, Blut, Kälte, Dämonen, Schuld) sind primär als Metapher, Allegorie oder atmosphärisches Bild gemeint – nicht als Einladung zu wörtlicher Grausamkeit, Schock-Effekten oder Zynismus.",
  "- Halte Konflikte, Dialoge und Beschreibungen geerdet, charaktergetrieben und erzählerisch maßvoll.",
].join("\n");

export const sceneOpeningSchema = z.object({
  opening: z.string().min(1).describe("Stimmungsvolle Eröffnungs-Erzählung in 3-5 Sätzen auf Deutsch"),
  initialPlot: z.string().optional().describe(
    "Geheimer Einstiegs-Plot / roter Faden für den Spielleiter-Merkzettel (1-3 Sätze, für Charaktere unsichtbar)",
  ),
  titleSubtitle: z.string().optional().describe(
    "Kurzer, stimmungsvoller Buch-Untertitel passend zum Einstiegs-Plot (2-5 Wörter, ohne den Basistitel zu wiederholen)",
  ),
});

export const directorExtraSchema = z.object({
  name: z.string().min(1).describe("Kurzer Name oder Bezeichnung (z. B. 'Gast am Nebentisch', 'Kellnerin')"),
  role: z.string().optional().describe("Optionale kurze Rolle"),
  dialogue: z.string().min(1).describe("Kurze Reaktion/Dialog des Statisten in der Szene"),
});

export const directorPlanSchema = z.object({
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

export function stripNullishValues(value: unknown): unknown {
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
