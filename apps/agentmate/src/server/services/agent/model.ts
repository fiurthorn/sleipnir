/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { loadAgentConfig, type ResolvedAgentProvider } from "../config.ts";
import { connectMcpPool, invokeMcpTool, parseMcpJsonText } from "../mcp-client.ts";
import type { AgentModelOption, PendingQueueStatus, PendingScanSummary } from "./types.ts";

export function getTriageCronSchedule(): string {
  return Deno.env.get("TRIAGE_CRON") || "0 3 * * *";
}

export function getTriageMaxItems(): number {
  const raw = Number(Deno.env.get("TRIAGE_MAX_ITEMS") ?? "25");
  return Number.isInteger(raw) && raw >= 0 ? raw : 25;
}

export function getTriageMaxMinutes(): number {
  const raw = Number(Deno.env.get("TRIAGE_MAX_MINUTES") ?? "15");
  return Number.isFinite(raw) && raw > 0 ? raw : 15;
}

export function resolveModel(requestedModelId?: string) {
  const config = loadAgentConfig();
  const available = getAvailableAgentModels();
  if (available.length === 0) {
    throw new Error("Keine Modelle in providers.json konfiguriert");
  }

  const selected = requestedModelId ? available.find((m) => m.id === requestedModelId) : available[0];

  if (!selected) {
    throw new Error(`Modell '${requestedModelId}' ist nicht konfiguriert`);
  }

  const [providerId, ...rest] = selected.id.split(":");
  const rawModelId = rest.join(":");
  const provider: ResolvedAgentProvider | undefined = config.providers.find(
    (p) => p.id === providerId,
  );

  if (!provider || !provider.apiKey) {
    throw new Error(`Provider '${providerId}' hat keinen gültigen API-Key`);
  }

  const client = createOpenAICompatible({
    name: provider.id,
    baseURL: provider.baseUrl,
    apiKey: provider.apiKey,
    supportsStructuredOutputs: true,
    headers: {
      "HTTP-Referer": "https://sleipnir.local",
      "X-Title": "Sleipnir Agentmate",
    },
  });

  return client.chatModel(rawModelId);
}

/**
 * Lists all configured models across ready providers.
 */
export function getAvailableAgentModels(): AgentModelOption[] {
  const config = loadAgentConfig();
  const list: AgentModelOption[] = [];

  for (const p of config.providers) {
    if (!p.apiKey) continue;
    for (const m of p.models) {
      list.push({
        id: `${p.id}:${m.id}`,
        name: m.name,
        provider: p.id,
        providerName: p.name,
      });
    }
  }

  return list;
}

export async function getMcpAndQueueStatus(): Promise<{
  mcpServers: Awaited<ReturnType<typeof connectMcpPool>>["statuses"];
  pendingQueue: PendingQueueStatus;
}> {
  const config = loadAgentConfig();
  const pool = await connectMcpPool(config.mcpServers);
  try {
    const scanmateStatus = pool.statuses.find((s) => s.id === "scanmate");
    if (!scanmateStatus?.connected) {
      return {
        mcpServers: pool.statuses,
        pendingQueue: {
          available: false,
          count: 0,
          items: [],
          error: scanmateStatus?.error ?? "ScanMate MCP offline",
        },
      };
    }

    try {
      const pendingRes = await invokeMcpTool(pool.tools, "scanmate_list_pending", {});
      const pendingData = parseMcpJsonText<{ count: number; items: PendingScanSummary[] }>(
        pendingRes,
      );
      const items = Array.isArray(pendingData.items) ? pendingData.items : [];
      return {
        mcpServers: pool.statuses,
        pendingQueue: {
          available: true,
          count: typeof pendingData.count === "number" ? pendingData.count : items.length,
          items,
        },
      };
    } catch (err) {
      return {
        mcpServers: pool.statuses,
        pendingQueue: {
          available: false,
          count: 0,
          items: [],
          error: err instanceof Error ? err.message : "Queue konnte nicht geladen werden",
        },
      };
    }
  } finally {
    await pool.closeAll();
  }
}

/**
 * Inspects MCP server connectivity and returns available tool counts.
 */
export async function getMcpStatuses() {
  const config = loadAgentConfig();
  const pool = await connectMcpPool(config.mcpServers);
  try {
    return pool.statuses;
  } finally {
    await pool.closeAll();
  }
}
