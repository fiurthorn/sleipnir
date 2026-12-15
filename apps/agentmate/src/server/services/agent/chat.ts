/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { generateText, stepCountIs, tool } from "ai";
import { z } from "zod";
import { loadAgentConfig } from "../config.ts";
import { getSharedHermesSearchService } from "../hermes-search.ts";
import { connectMcpPool } from "../mcp-client.ts";
import { resolveModel } from "./model.ts";
import type { AssistantChatResult, ChatTurnMessage } from "./types.ts";

function getCurrentDateTimeSnapshot(): {
  iso: string;
  date: string;
  time: string;
  weekday: string;
  timezone: string;
} {
  const now = new Date();
  const timezone = "Europe/Berlin";
  return {
    iso: now.toISOString(),
    date: now.toLocaleDateString("de-DE", { timeZone: timezone, day: "2-digit", month: "2-digit", year: "numeric" }),
    time: now.toLocaleTimeString("de-DE", { timeZone: timezone, hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    weekday: now.toLocaleDateString("de-DE", { timeZone: timezone, weekday: "long" }),
    timezone,
  };
}

/**
 * Runs a general assistant chat turn with MCP tool access (ScanMate, NoteMate, HomeMate, EventMate).
 */
export async function runAssistantChat(options: {
  modelId?: string;
  messages: ChatTurnMessage[];
}): Promise<AssistantChatResult> {
  const model = resolveModel(options.modelId);
  const config = loadAgentConfig();
  const pool = await connectMcpPool(config.mcpServers);
  const localTools = {
    get_current_datetime: tool({
      description:
        "Liefert das aktuelle Datum, den Wochentag und die Uhrzeit (Europe/Berlin). Nutze dies bei Zeit-, Termin- oder 'heute/diese Woche'-Fragen.",
      inputSchema: z.object({}),
      execute: () => getCurrentDateTimeSnapshot(),
    }),
    hermes_search: tool({
      description:
        "Durchsucht den persönlichen Hermes-Dateibestand (Hörbücher, Musik, Videos, Bücher, Foto-Alben, Haushaltsdokumente) read-only und liefert direkte Links (inkl. vlc:// bei Audio/Video).",
      inputSchema: z.object({
        query: z.string().min(1).describe("Suchbegriff (Titel, Autor, Interpret, Album, Dateiname)"),
        segment: z
          .enum(["audiobooks", "music", "video", "literatur", "images", "dokumente"])
          .optional()
          .describe("Optionaler Filter auf genau ein Segment"),
        limit: z.number().int().min(1).max(20).optional().describe("Max. Treffer (Standard: 8)"),
      }),
      execute: async ({ query, segment, limit }) => {
        const hits = await getSharedHermesSearchService().search(query, segment, limit ?? 8);
        return { count: hits.length, hits };
      },
    }),
  };

  try {
    const result = await generateText({
      model,
      abortSignal: AbortSignal.timeout(90_000),
      system:
        "Du bist Agentmate, ein hilfreicher persönlicher Assistent im Sleipnir-System. Du hast über MCP Zugriff auf ScanMate (Belege & Dokumente), NoteMate (Notizen, Rezepte & Kanban), HomeMate (Smart-Home-Geräte & Regeln) und EventMate (System-Events & Telemetrie) sowie auf die lokalen Tools get_current_datetime und hermes_search (Read-Only-Suche über Hörbücher, Musik, Videos, Bücher, Foto-Alben und Haushaltsdokumente auf Hermes inkl. direkter/vlc://-Links). Wenn der Nutzer ein Foto (z. B. ein Rezept oder einen Beleg) anhängt, analysiere es und nutze bei Bedarf direkt die passenden Tools. WICHTIG: Prüfe vor Kanban-Aktionen zuerst mit notemate_kanban_list_boards, welche Boards und Spalten existieren. Behaupte NIEMALS, etwas angelegt, gespeichert, geändert, verschoben oder gelöscht zu haben, wenn das passende Tool nicht tatsächlich erfolgreich ohne Fehler ausgeführt wurde. Schlägt ein Tool fehl, nenne den Fehler offen. Antworte präzise auf Deutsch.",
      tools: { ...pool.tools, ...localTools },
      stopWhen: stepCountIs(10),
      messages: options.messages.map((m) => {
        if (m.role === "user" && m.image) {
          return {
            role: "user" as const,
            content: [
              { type: "text" as const, text: m.content || "Bitte analysiere dieses Bild." },
              { type: "image" as const, image: m.image },
            ],
          };
        }
        return {
          role: m.role,
          content: m.content,
        };
      }),
    });

    const toolsUsed = new Set<string>();
    const toolErrors: string[] = [];
    for (const step of result.steps) {
      for (const call of step.toolCalls) {
        toolsUsed.add(call.toolName);
      }
      for (const tr of step.toolResults ?? []) {
        const out = (tr as { output?: unknown }).output;
        if (!out || typeof out !== "object") continue;
        const record = out as Record<string, unknown>;
        if ("error" in record && record.error) {
          toolErrors.push(`${tr.toolName}: ${String(record.error)}`);
        } else if (record.isError === true && Array.isArray(record.content)) {
          const msg = record.content
            .map((part) => part && typeof part === "object" && "text" in part ? String((part as { text: unknown }).text) : "")
            .filter(Boolean)
            .join(" ");
          toolErrors.push(`${tr.toolName}: ${msg || "MCP-Fehler"}`);
        }
      }
    }

    const usedList = Array.from(toolsUsed);
    const replyText = result.text || "(Keine Textantwort erhalten)";
    const SAVE_HALLUCINATION_RE =
      /(?:habe|wurde|wurden|ist|sind)\s+(?:ich\s+)?(?:jetzt\s+|nun\s+|soeben\s+)?(?:entsprechend\s+|alle[sn]?\s+)?(?:gespeichert|aktualisiert|geändert|angepasst|angelegt|erstellt|eingetragen|verschoben|gelöscht|ausgeführt)/i;
    const hasMutatingTool = usedList.some((name) =>
      /(?:create|add|update|move|delete|save|write|set|toggle|control|send|archive|ingest|resolve|run|trigger)/i
        .test(name)
    );
    const hallucinationNote = !hasMutatingTool && SAVE_HALLUCINATION_RE.test(replyText)
      ? "\n\n_(⚠️ Hinweis: In diesem Zug wurde kein schreibendes Tool aufgerufen — es wurde nichts gespeichert oder geändert.)_"
      : "";
    const toolErrorNote = toolErrors.length > 0 ? `\n\n_(⚠️ Tool-Fehler: ${toolErrors.slice(0, 3).join("; ")})_` : "";

    console.info(
      `[Agentmate Chat] model=${options.modelId || "default"} steps=${result.steps.length} tools=${usedList.join(",") || "none"}${
        toolErrors.length ? ` errors=${toolErrors.join(" | ")}` : ""
      }`,
    );

    return {
      reply: `${replyText}${hallucinationNote}${toolErrorNote}`,
      toolsUsed: usedList,
    };
  } finally {
    await pool.closeAll();
  }
}
