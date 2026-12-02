/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";

interface ConfigModelItem {
  id: string;
  name: string;
}

interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  textModels?: ConfigModelItem[];
}

export interface StudioTextModelInfo {
  id: string;
  name: string;
  provider: string;
  providerName: string;
}

let envLoaded = false;

function ensureEnvLoaded(): void {
  if (envLoaded) return;
  envLoaded = true;

  const candidates = [
    new URL("../../../.env", import.meta.url).pathname,
    new URL("../../../../../.env", import.meta.url).pathname,
  ];
  for (const envPath of candidates) {
    try {
      const content = Deno.readTextFileSync(envPath);
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!Deno.env.get(key)) Deno.env.set(key, val);
      }
    } catch {
      // ignore missing .env
    }
  }
}

function resolveEnvValue(value?: string): string {
  if (!value) return "";
  ensureEnvLoaded();
  return value.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, k: string) => Deno.env.get(k) ?? "");
}

function loadProviders(): { id: string; name: string; baseUrl: string; apiKey: string; textModels: ConfigModelItem[] }[] {
  const configPath = new URL("../../../providers.json", import.meta.url).pathname;
  const raw = Deno.readTextFileSync(configPath);
  const parsed = JSON.parse(raw) as { providers?: ProviderConfig[] };
  return (parsed.providers ?? [])
    .map((p) => ({
      id: p.id,
      name: p.name,
      baseUrl: resolveEnvValue(p.baseUrl),
      apiKey: resolveEnvValue(p.apiKey),
      textModels: p.textModels ?? [],
    }))
    .filter((p) => Boolean(p.baseUrl) && Boolean(p.apiKey));
}

export function getAvailableTextModels(): StudioTextModelInfo[] {
  try {
    const providers = loadProviders();
    const list: StudioTextModelInfo[] = [];
    for (const p of providers) {
      for (const m of p.textModels) {
        list.push({
          id: `${p.id}:${m.id}`,
          name: m.name,
          provider: p.id,
          providerName: p.name,
        });
      }
    }
    return list;
  } catch {
    return [];
  }
}

function resolveTextModel(modelId?: string) {
  const providers = loadProviders();
  if (providers.length === 0) {
    throw new Error("Kein KI-Provider konfiguriert (prüfe .env / providers.json).");
  }

  let selectedProvider = providers[0];
  let selectedModelName = providers[0].textModels[0]?.id ?? "";

  if (modelId && modelId.includes(":")) {
    const [pid, ...rest] = modelId.split(":");
    const found = providers.find((p) => p.id === pid);
    if (found) {
      selectedProvider = found;
      selectedModelName = rest.join(":");
    }
  }

  if (!selectedModelName) {
    throw new Error("Kein Text-Modell verfügbar.");
  }

  const client = createOpenAICompatible({
    name: selectedProvider.id,
    baseURL: selectedProvider.baseUrl,
    apiKey: selectedProvider.apiKey,
    headers: {
      "HTTP-Referer": "https://sleipnir.local",
      "X-Title": "Sleipnir Schattenbild",
    },
  });
  return client.chatModel(selectedModelName);
}

export async function runStudioAssistant(options: {
  mode: "workshop" | "lektor";
  modelId?: string;
  messages: { role: "user" | "assistant"; content: string }[];
  rawMarkdown: string;
  selection?: string;
}): Promise<string> {
  const model = resolveTextModel(options.modelId);
  const isLektor = options.mode === "lektor";

  const systemPrompt = isLektor
    ? [
      "Du bist der Lektorats- & Regie-Prozessor im Hörspiel-Studio 'Schattenbild'.",
      "Deine Aufgaben:",
      "1. Prüfe auf Orthografie, Grammatik, Flexion, Syntax, Logik/Semantik und streiche unnötige Wiederholungen.",
      "2. Optimiere gezielt für das LAUTE VORLESEN (Sprechfluss, kurze klare Sätze, keine Zungenbrecher).",
      "3. Setze als Hörspiel-Regisseur sinnvolle Atempausen ([0.3s], [0.6s], [1.2s]) und schlage bei heiklen Wörtern {Original|Aussprache} vor.",
      "4. Wenn der Nutzer eine Passage markiert hat oder eine Überarbeitung wünscht, liefere erst kurz deine konkreten Befunde (als Stichpunkte) und danach die direkt übernehmbare korrigierte Fassung in einem ```markdown ...``` Block.",
      "Antworte präzise auf Deutsch.",
    ].join("\n")
    : [
      "Du bist die Story- & Plot-Werkstatt im Hörspiel-Studio 'Schattenbild'.",
      "Format-Prinzipien:",
      "- Straffe 10–15-Minuten-Hörspiele (~1.300–1.500 Wörter), 3-Akt-Struktur (Hook → Zuspitzung → Pointe/Cliffhanger).",
      "- Ich-Erzähler-Hörspiel: Der Protagonist (z. B. [Voss]) trägt die Ich-Erzählung; Nebencharaktere ([Lumen], [Schwester], ...) übernehmen ihre wörtliche Rede mit eigenen Stimmen (M1–M5, F1–F5).",
      "- Halte dich bei Skript-Entwürfen strikt an die Studio-Syntax: [Szene: ...], [Sprecher], Pausen [0.4s] / [0.6s] / [1.2s], Aussprache {Original|Aussprache}.",
      "- Wenn du eine neue Szene oder einen überarbeiteten Abschnitt schreibst, gib ihn sauber in einem ```markdown ...``` Block aus, damit er direkt in den Editor übernommen werden kann.",
      "Antworte kreativ, pointiert und präzise auf Deutsch.",
    ].join("\n");

  const contextBlock = [
    "=== AKTUELLE EPISODE (YAML + SKRIPT) ===",
    options.rawMarkdown.slice(0, 18000),
    options.selection?.trim() ? `=== MARKIERTE PASSAGE AUS DEM EDITOR ===\n${options.selection.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const result = await generateText({
    model,
    system: `${systemPrompt}\n\n${contextBlock}`,
    messages: options.messages,
  });

  return result.text.trim();
}
