/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { reportEvent } from "@sleipnir/core";
import { generateText, Output } from "ai";
import { extractText, getDocumentProxy } from "unpdf";
import { z } from "zod";
import { loadAgentConfig } from "../config.ts";
import { connectMcpPool, invokeMcpTool, parseMcpJsonText } from "../mcp-client.ts";
import { getTriageMaxItems, getTriageMaxMinutes, resolveModel } from "./model.ts";
import type { PendingScanSummary, TriageItemResult, TriageRunReport } from "./types.ts";

const optionalString = z
  .string()
  .nullish()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined));

const optionalAmount = z.preprocess((val) => {
  if (val === null || val === undefined || val === "") return undefined;
  if (typeof val === "number") return Number.isFinite(val) ? val : undefined;
  if (typeof val === "string") {
    const normalized = val.replace(/[^\d.,-]/g, "").replace(",", ".");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}, z.number().optional());

const triageSchema = z.object({
  title: z.string().min(1).describe("Prägnanter Dokumenttitel"),
  category: z.string().min(1).describe("Kategorie (z. B. Rechnung, Vertrag, Brief, Beleg, Versicherung, Steuern, Gesundheit, Sonstiges)"),
  targetPath: z
    .string()
    .min(1)
    .describe("Relativer Zielordner nach dem Schema Kategorie/Absender/Jahr (z. B. 'Rechnung/EON/2026')"),
  sender: optionalString.describe("Absender / Aussteller"),
  recipient: optionalString.describe("Empfänger"),
  date: optionalString.describe("Dokumentdatum im Format YYYY-MM-DD"),
  dueDate: optionalString.describe("Fälligkeitsdatum im Format YYYY-MM-DD falls vorhanden"),
  totalAmount: optionalAmount.describe("Gesamtbetrag als Dezimalzahl falls vorhanden"),
  tags: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? [])
    .describe("3-5 kurze Schlagwörter"),
  summary: z.string().min(1).describe("Kurze 1-2-Satz-Zusammenfassung"),
  ocrText: optionalString.describe("Wichtigster erkannter Text / Kennzahlen"),
});

let lastTriageRun: TriageRunReport | null = null;
let triageRunning = false;

export function getLastTriageRun(): TriageRunReport | null {
  return lastTriageRun;
}

async function extractPdfTextSafe(pdfBase64: string): Promise<string> {
  try {
    const clean = pdfBase64.replace(/^data:application\/pdf;base64,/, "").replace(/\s/g, "");
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    return typeof text === "string" ? text.trim() : "";
  } catch (err) {
    console.warn("[Agentmate] PDF-Textextraktion fehlgeschlagen:", err instanceof Error ? err.message : err);
    return "";
  }
}

const MONTH_YEAR_TAG_RE =
  /^(Januar|Februar|März|Maerz|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jan|Feb|Mrz|Apr|Jun|Jul|Aug|Sep|Sept|Okt|Nov|Dez)\s+((?:19|20)\d{2})$/i;

/**
 * Splits combined "Monat Jahr" tags into separate month and year tags and deduplicates case-insensitively.
 */
export function normalizeTriageTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  for (const tag of tags) {
    const trimmed = tag.trim();
    const match = trimmed.match(MONTH_YEAR_TAG_RE);
    if (match) {
      pushTag(match[1]);
      pushTag(match[2]);
      continue;
    }
    pushTag(trimmed);
  }

  return result;
}

/**
 * Analyzes all pending scans in ScanMate and archives them automatically
 * with `reviewed: false` so the user can review them in ScanMate.
 */
async function archiveAllPendingScans(modelId?: string): Promise<TriageItemResult[]> {
  const model = resolveModel(modelId);
  const config = loadAgentConfig();
  const scanmateServer = config.mcpServers.filter((s) => s.id === "scanmate");
  const pool = await connectMcpPool(scanmateServer);

  try {
    const scanmateStatus = pool.statuses.find((s) => s.id === "scanmate");
    if (!scanmateStatus?.connected) {
      throw new Error(
        `ScanMate MCP nicht erreichbar (${scanmateStatus?.url ?? "unbekannt"}): ${scanmateStatus?.error ?? "offline"}`,
      );
    }

    const pendingRes = await invokeMcpTool(pool.tools, "scanmate_list_pending", {});
    const pendingData = parseMcpJsonText<{ count: number; items: PendingScanSummary[] }>(
      pendingRes,
    );

    if (!pendingData.items || pendingData.items.length === 0) {
      return [];
    }

    const foldersRes = await invokeMcpTool(pool.tools, "scanmate_list_folders", {});
    const foldersData = parseMcpJsonText<{ folders: string[] }>(foldersRes);
    const existingFolders = foldersData.folders ?? [];

    const results: TriageItemResult[] = [];
    const maxItems = getTriageMaxItems();
    const deadlineMs = Date.now() + getTriageMaxMinutes() * 60_000;

    for (const item of pendingData.items) {
      if (maxItems > 0 && results.length >= maxItems) {
        console.log(`[Agentmate] Triage Batch-Limit (${maxItems}) erreicht, Rest folgt beim nächsten Lauf.`);
        break;
      }
      if (Date.now() >= deadlineMs) {
        console.log("[Agentmate] Triage Zeit-Limit erreicht, Rest folgt beim nächsten Lauf.");
        break;
      }
      try {
        const imgRes = await invokeMcpTool(pool.tools, "scanmate_get_pending_images", {
          id: item.id,
        });
        const textPart = (imgRes.content ?? []).find((p) => p.type === "text" && typeof p.text === "string");
        let pendingPdfBase64 = "";
        if (textPart?.text) {
          try {
            const meta = JSON.parse(textPart.text) as { sourceType?: string; pdfBase64?: string };
            if (meta.sourceType === "pdf" && typeof meta.pdfBase64 === "string" && meta.pdfBase64) {
              pendingPdfBase64 = meta.pdfBase64;
            }
          } catch {
            // ignore non-json
          }
        }

        const imageParts = (imgRes.content ?? [])
          .filter((part) => part.type === "image" && typeof part.data === "string")
          .map((part) => ({
            type: "image" as const,
            image: `data:${part.mimeType ?? "image/jpeg"};base64,${part.data}`,
          }));

        let pdfExtractedText = "";
        if (pendingPdfBase64) {
          pdfExtractedText = await extractPdfTextSafe(pendingPdfBase64);
        }

        const mediaParts = pendingPdfBase64 && pdfExtractedText.length < 20
          ? [{
            type: "file" as const,
            data: pendingPdfBase64,
            mediaType: "application/pdf",
          }]
          : imageParts;

        if (mediaParts.length === 0 && !pdfExtractedText) {
          results.push({
            pendingId: item.id,
            label: item.label,
            pageCount: item.pageCount,
            title: item.label || `Scan ${item.id}`,
            category: "Sonstiges",
            targetPath: "Sonstiges",
            summary: "Keine Bild- oder PDF-Daten gefunden.",
            archived: false,
            error: "Keine Bild- oder PDF-Daten im Pending-Scan",
          });
          continue;
        }

        const promptText = [
          "Analysiere diesen gescannten Beleg / dieses Dokument für die Archivierung.",
          item.label ? `Hinweis-Label vom Nutzer: "${item.label}".` : "",
          existingFolders.length > 0
            ? `Bestehende Archiv-Ordner (bevorzuge konsistente Schreibweisen): ${existingFolders.join(", ")}`
            : "Es existieren noch keine Unterordner.",
          pdfExtractedText ? `\n--- EXTRAHIERTER PDF-TEXT ---\n${pdfExtractedText.slice(0, 12_000)}\n--- ENDE PDF-TEXT ---` : "",
          "Wichtige Extraktionsregeln:",
          "- `sender`: Extrahiere den vollständigen Absender/Aussteller aus dem Briefkopf oder Text.",
          "- `recipient`: Extrahiere den Empfänger falls angegeben.",
          "- `date`: Dokument- oder Bescheiddatum im Format YYYY-MM-DD.",
          "- `dueDate`: Fälligkeitsdatum oder nächster Zahlungstermin im Format YYYY-MM-DD, falls im Dokument genannt.",
          "- `totalAmount`: Gesamtbetrag als Dezimalzahl (z. B. 3191.97), falls genannt.",
          "- `tags`: Vergib IMMER 3 bis 5 prägnante deutsche Schlagwörter (niemals leeres Array). Kombiniere Monat und Jahr NIEMALS in einem Tag (z. B. statt 'Mai 2018' immer getrennt 'Mai' und '2018').",
          "- `targetPath`: Möglichst das Schema `Kategorie/Absender/Jahr` (z. B. `Rechnung/EON/2026` oder `Bescheid/Stadt_Betzenstein/2026`). Übernimm bekannte Firmennamen aus den bestehenden Ordnern exakt ohne OCR-Störzeichen (z. B. keine führenden Ziffern).",
        ]
          .filter(Boolean)
          .join("\n");

        let extracted: z.infer<typeof triageSchema>;
        try {
          const result = await generateText({
            model,
            abortSignal: AbortSignal.timeout(45_000),
            system:
              "Du bist ein präziser deutscher Dokumenten-Archivar. Extrahiere alle relevanten Metadaten vollständig aus den Belegbildern (insbesondere Absender, Empfänger, Datum, Fälligkeit/Zahlungstermin, Betrag und 3-5 deutsche Tags). Antworte strikt im geforderten JSON-Schema.",
            output: Output.object({
              schema: triageSchema,
            }),
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: promptText },
                  ...mediaParts,
                ],
              },
            ],
          });
          extracted = result.output;
        } catch (structuredErr) {
          console.warn(
            "[Agentmate] Structured output failed, retrying with plain JSON extraction:",
            structuredErr instanceof Error ? structuredErr.message : structuredErr,
          );
          const jsonFallbackPrompt = [
            promptText,
            "",
            "Antworte AUSSCHLIESSLICH mit einem validen JSON-Objekt (ohne Markdown-Codeblock) mit diesen Feldern:",
            '{ "title": string, "category": string, "targetPath": string, "sender"?: string, "recipient"?: string, "date"?: "YYYY-MM-DD", "dueDate"?: "YYYY-MM-DD", "totalAmount"?: number, "tags": string[], "summary": string, "ocrText"?: string }',
          ].join("\n");

          const fallbackRes = await generateText({
            model,
            abortSignal: AbortSignal.timeout(45_000),
            system: "Du bist ein präziser deutscher Dokumenten-Archivar. Antworte ausschließlich mit einem validen JSON-Objekt.",
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: jsonFallbackPrompt },
                  ...mediaParts,
                ],
              },
            ],
          });

          const match = fallbackRes.text.match(/\{[\s\S]*\}/);
          if (!match) {
            throw structuredErr;
          }
          extracted = triageSchema.parse(JSON.parse(match[0]));
        }

        const normalizedTags = normalizeTriageTags(extracted.tags);

        await invokeMcpTool(pool.tools, "scanmate_archive_pending", {
          pendingId: item.id,
          title: extracted.title,
          category: extracted.category,
          targetPath: extracted.targetPath,
          sender: extracted.sender,
          recipient: extracted.recipient,
          date: extracted.date,
          dueDate: extracted.dueDate,
          totalAmount: extracted.totalAmount,
          tags: normalizedTags,
          summary: extracted.summary,
          ocrText: extracted.ocrText,
          reviewed: false,
        });

        if (extracted.targetPath && !existingFolders.includes(extracted.targetPath)) {
          existingFolders.push(extracted.targetPath);
        }

        results.push({
          pendingId: item.id,
          label: item.label,
          pageCount: item.pageCount,
          title: extracted.title,
          category: extracted.category,
          targetPath: extracted.targetPath,
          sender: extracted.sender,
          date: extracted.date,
          totalAmount: extracted.totalAmount,
          summary: extracted.summary,
          archived: true,
        });
      } catch (err) {
        results.push({
          pendingId: item.id,
          label: item.label,
          pageCount: item.pageCount,
          title: item.label || `Scan ${item.id}`,
          category: "Sonstiges",
          targetPath: "Sonstiges",
          summary: "Analyse oder Archivierung fehlgeschlagen",
          archived: false,
          error: err instanceof Error ? err.message : "Unbekannter Fehler",
        });
      }
    }

    return results;
  } finally {
    await pool.closeAll();
  }
}

/**
 * Executes a triage run (scheduled by Deno.cron or triggered manually) and stores its report.
 */
export async function runTriageJob(
  source: "cron" | "manual",
  modelId?: string,
): Promise<TriageRunReport> {
  if (triageRunning) {
    throw new Error("Ein Triage-Lauf ist bereits aktiv.");
  }

  triageRunning = true;
  const ranAt = new Date().toISOString();

  try {
    const items = await archiveAllPendingScans(modelId);
    const report: TriageRunReport = {
      ranAt,
      source,
      count: items.length,
      items,
    };
    lastTriageRun = report;
    const archivedCount = items.filter((i) => i.archived).length;
    const failedCount = items.length - archivedCount;
    if (items.length === 0) {
      void reportEvent({
        source: "agentmate",
        severity: "info",
        category: "system",
        title: "Dokumenten-Triage: nichts zu tun",
        details: "Keine offenen Scans in der Warteschlange.",
        dedupeKey: `agentmate:triage:${source}`,
        meta: { source, count: 0, archived: 0, failed: 0 },
      });
    } else {
      const summaryLines = items.slice(0, 20).map((item) =>
        `- ${item.title || item.pendingId} -> ${item.targetPath}${item.error ? ` (Fehler: ${item.error})` : ""}`
      );
      if (items.length > 20) {
        summaryLines.push(`… und ${items.length - 20} weitere`);
      }
      void reportEvent({
        source: "agentmate",
        severity: failedCount > 0 ? "warning" : "info",
        category: failedCount > 0 ? "error" : "system",
        title: failedCount > 0
          ? `Dokumenten-Triage: ${archivedCount}/${items.length} archiviert (${failedCount} Fehler)`
          : `Dokumenten-Triage: ${archivedCount} Dokument(e) archiviert`,
        details: summaryLines.join("\n"),
        dedupeKey: `agentmate:triage:${source}`,
        meta: { source, count: items.length, archived: archivedCount, failed: failedCount },
      });
    }
    return report;
  } catch (err) {
    const report: TriageRunReport = {
      ranAt,
      source,
      count: 0,
      items: [],
      error: err instanceof Error ? err.message : "Triage fehlgeschlagen",
    };
    lastTriageRun = report;
    void reportEvent({
      source: "agentmate",
      severity: "error",
      category: "error",
      title: "Dokumenten-Triage fehlgeschlagen",
      details: report.error,
      dedupeKey: `agentmate:triage:${source}:error`,
      meta: { source },
    });
    return report;
  } finally {
    triageRunning = false;
  }
}
