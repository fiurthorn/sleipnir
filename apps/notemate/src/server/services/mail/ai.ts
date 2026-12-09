/**
 * @project Sleipnir Stack / Notemate Mail
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { createMCPClient, type MCPClient } from "@ai-sdk/mcp";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { loadSharedProvidersConfig, type SharedResolvedMcpServer } from "@sleipnir/core";
import { generateText, stepCountIs, tool, type ToolSet } from "ai";
import { z } from "zod";

export interface MailChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface MailDraftSnapshot {
  to: string;
  cc: string;
  subject: string;
  markdown: string;
  account: "ionos" | "gmail";
}

export interface MailDraftPatch {
  to?: string;
  cc?: string;
  subject?: string;
  markdown?: string;
}

export interface MailAiChatResult {
  reply: string;
  toolsUsed: string[];
  draftPatch: MailDraftPatch | null;
}

const EXCLUDED_CREATIVE_MCPS = new Set(["skaldmate", "chatmate", "schattenbild"]);

const DEFAULT_MCP_FALLBACKS: SharedResolvedMcpServer[] = [
  { id: "notemate", name: "Notemate", url: "http://localhost:3003/mcp" },
  { id: "scanmate", name: "Scanmate", url: "http://localhost:3004/mcp" },
  { id: "eventmate", name: "Eventmate", url: "http://localhost:3008/mcp" },
  { id: "homemate", name: "Homemate", url: "http://localhost:3009/mcp" },
];

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripHtmlTags(input: string): string {
  return decodeHtmlEntities(input.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

/** Führt eine kompakte Websuche über DuckDuckGo HTML durch. */
async function performWebSearch(query: string, maxResults = 5): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) SleipnirMailBot/1.0",
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    throw new Error(`Websuche fehlgeschlagen (HTTP ${res.status})`);
  }
  const html = await res.text();
  const results: Array<{ title: string; url: string; snippet: string }> = [];
  const blockRegex =
    /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:class="result__snippet"[^>]*>([\s\S]*?)<\/a>|class="result__snippet"[^>]*>([\s\S]*?)<\/div>)?/gi;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(html)) !== null && results.length < maxResults) {
    let url = decodeHtmlEntities(match[1]);
    const uddgMatch = /[?&]uddg=([^&]+)/.exec(url);
    if (uddgMatch) {
      try {
        url = decodeURIComponent(uddgMatch[1]);
      } catch {
        // keep original URL
      }
    }
    const title = stripHtmlTags(match[2]);
    const snippet = stripHtmlTags(match[3] || match[4] || "");
    if (title && url) {
      results.push({ title, url, snippet });
    }
  }
  return results;
}

/** Lädt den Textinhalt einer Webseite für Detail-Recherchen. */
async function fetchWebpageText(url: string): Promise<string> {
  if (!/^https?:\/\//i.test(url)) {
    throw new Error("Nur http:// und https:// URLs erlaubt.");
  }
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) SleipnirMailBot/1.0" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    throw new Error(`Seite konnte nicht geladen werden (HTTP ${res.status})`);
  }
  const raw = await res.text();
  const cleaned = raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");
  return stripHtmlTags(cleaned).slice(0, 6000);
}

function resolveMailAiModel(requestedModelId?: string) {
  const { providers } = loadSharedProvidersConfig();
  if (providers.length === 0) {
    throw new Error("Keine KI-Provider in providers.json konfiguriert.");
  }

  let selectedProvider = providers[0];
  let selectedModelId = selectedProvider.models[0]?.id || "";

  if (requestedModelId?.trim()) {
    for (const p of providers) {
      const found = p.models.find((m) => m.id === requestedModelId.trim());
      if (found) {
        selectedProvider = p;
        selectedModelId = found.id;
        break;
      }
    }
  }

  if (!selectedModelId) {
    throw new Error("Kein KI-Modell verfügbar.");
  }

  const client = createOpenAICompatible({
    name: selectedProvider.id,
    baseURL: selectedProvider.baseUrl,
    apiKey: selectedProvider.apiKey || "not-needed",
    headers: {
      "HTTP-Referer": "https://note.mate.fiurthorn.de",
      "X-Title": "Sleipnir Notemate Mail",
    },
  });

  return client(selectedModelId);
}

async function connectProductivityMcpTools(): Promise<{ tools: ToolSet; closeAll: () => Promise<void> }> {
  const loaded = loadSharedProvidersConfig();
  const mcpServers = loaded.mcpServers.length > 0 ? loaded.mcpServers : DEFAULT_MCP_FALLBACKS;
  const allowedServers = mcpServers.filter((s) => !EXCLUDED_CREATIVE_MCPS.has(s.id.toLowerCase()));
  const tools: ToolSet = {};
  const clients: MCPClient[] = [];

  await Promise.all(
    allowedServers.map(async (server) => {
      try {
        const client = await createMCPClient({
          transport: { type: "http", url: server.url },
        });
        clients.push(client);
        const serverTools = await client.tools();
        for (const [name, fn] of Object.entries(serverTools)) {
          tools[name] = fn;
        }
      } catch {
        // Unreachable MCP server is skipped gracefully
      }
    }),
  );

  return {
    tools,
    closeAll: async () => {
      await Promise.all(clients.map((c) => c.close().catch(() => {})));
    },
  };
}

/** Liefert verfügbare KI-Modelle gruppiert nach Provider für `<ModelSelect>`. */
export function listMailAiModelGroups(): Array<{ id: string; label: string; models: Array<{ id: string; name: string }> }> {
  const { providers } = loadSharedProvidersConfig();
  return providers
    .filter((p) => p.models.length > 0)
    .map((p) => ({
      id: p.id,
      label: p.name,
      models: p.models.map((m) => ({ id: m.id, name: m.name })),
    }));
}

/** Führt einen Chat-Turn im Mail-Composer aus (inkl. MCP-Tools, Webrecherche & Live-Draft-Bearbeitung). */
export async function runMailComposeChat(options: {
  modelId?: string;
  messages: MailChatTurn[];
  draft: MailDraftSnapshot;
}): Promise<MailAiChatResult> {
  const model = resolveMailAiModel(options.modelId);
  const mcpPool = await connectProductivityMcpTools();
  let draftPatch: MailDraftPatch | null = null;

  const localTools = {
    web_search: tool({
      description: "Durchsucht das Web (DuckDuckGo) nach aktuellen Informationen, Adressen, Öffnungszeiten, Preisen oder Fakten.",
      inputSchema: z.object({
        query: z.string().min(1).describe("Suchanfrage"),
      }),
      execute: async ({ query }) => {
        const results = await performWebSearch(query, 5);
        return { query, results };
      },
    }),
    fetch_webpage: tool({
      description: "Lädt den Textinhalt einer konkreten http/https-URL aus einer Websuche.",
      inputSchema: z.object({
        url: z.string().url().describe("Vollständige URL"),
      }),
      execute: async ({ url }) => {
        const text = await fetchWebpageText(url);
        return { url, text };
      },
    }),
    update_mail_draft: tool({
      description: "Aktualisiert direkt den E-Mail-Entwurf und die Live-Vorschau des Nutzers (Empfänger, CC, Betreff oder Markdown-Text).",
      inputSchema: z.object({
        to: z.string().optional().describe("Kommagetrennte Empfänger-Adressen"),
        cc: z.string().optional().describe("Kommagetrennte CC-Adressen"),
        subject: z.string().optional().describe("E-Mail-Betreff"),
        markdown: z.string().optional().describe("Kompletter neuer GitHub-Flavored-Markdown-Inhalt der E-Mail"),
      }),
      execute: (patch) => {
        draftPatch = { ...(draftPatch ?? {}), ...patch };
        return { ok: true, updatedFields: Object.keys(patch) };
      },
    }),
  };

  try {
    const systemPrompt = [
      "Du bist der integrierte Mail-Assistent in Notemate.",
      "Du unterstützt Stefan beim Verfassen, Recherchieren und Überarbeiten von E-Mails.",
      "Dir stehen folgende Fähigkeiten zur Verfügung:",
      "1. `update_mail_draft`: Bearbeite damit direkt Betreff, Empfänger, CC oder den Markdown-Body der E-Mail (die Vorschau rechts aktualisiert sich sofort live).",
      "2. `web_search` & `fetch_webpage`: Für aktuelle Webrecherche.",
      "3. MCP-Tools (NoteMate, ScanMate, EventMate, HomeMate): Um Notizen, Rezepte, Kanban-Karten, Dokumente/Belege oder Systemdaten direkt nachzuschlagen und in die Mail einzubauen.",
      "",
      "Aktueller E-Mail-Entwurf:",
      `- Konto: ${options.draft.account}`,
      `- An: ${options.draft.to || "(leer)"}`,
      `- CC: ${options.draft.cc || "(leer)"}`,
      `- Betreff: ${options.draft.subject || "(leer)"}`,
      "- Aktueller Markdown-Body:",
      "```markdown",
      options.draft.markdown || "(leer)",
      "```",
      "",
      "Wenn der Nutzer möchte, dass der Text/Betreff geändert oder ergänzt wird, nutze immer `update_mail_draft` mit dem vollständigen neuen Text (oder Betreff), statt den Text nur im Chat zu posten. Antworte kompakt auf Deutsch.",
    ].join("\n");

    const result = await generateText({
      model,
      abortSignal: AbortSignal.timeout(90_000),
      system: systemPrompt,
      tools: { ...mcpPool.tools, ...localTools },
      stopWhen: stepCountIs(10),
      messages: options.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    const toolsUsed = new Set<string>();
    for (const step of result.steps) {
      for (const call of step.toolCalls) {
        toolsUsed.add(call.toolName);
      }
    }

    return {
      reply: result.text || (draftPatch ? "Entwurf wurde aktualisiert." : "(Keine Antwort erhalten)"),
      toolsUsed: Array.from(toolsUsed),
      draftPatch,
    };
  } finally {
    await mcpPool.closeAll();
  }
}
