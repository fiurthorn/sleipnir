/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { getNotemateUrl } from "./config.ts";
import { getEventById, updateEventStatus } from "./events.ts";

export interface NotemateBoardSummary {
  id: string;
  title: string;
  columns: string[];
}

/** Fragt die verfügbaren Kanban-Boards von Notemate ab. */
export async function listNotemateBoards(): Promise<NotemateBoardSummary[]> {
  const res = await fetch(`${getNotemateUrl()}/api/kanban/boards`, {
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    throw new Error(`Notemate nicht erreichbar (${res.status})`);
  }
  const data = (await res.json()) as { boards?: Array<{ id: string; title: string; columns?: string[] }> };
  return (data.boards ?? []).map((b) => ({
    id: b.id,
    title: b.title,
    columns: Array.isArray(b.columns) ? b.columns : [],
  }));
}

/** Erstellt aus einem Eventmate-Eintrag eine Kanban-Karte in Notemate. */
export async function createKanbanCardFromEvent(
  eventId: string,
  boardId: string,
  column?: string,
  customTitle?: string,
): Promise<{ cardTitle: string; boardId: string }> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new Error("Event nicht gefunden");
  }

  const title = customTitle?.trim() || `[${event.source}] ${event.title}`;
  const descriptionLines = [
    `**Quelle:** ${event.source} · **Schweregrad:** ${event.severity} · **Kategorie:** ${event.category}`,
    `**Erstmalig:** ${event.createdAt} · **Häufigkeit:** ${event.count}x`,
  ];
  if (event.details) {
    descriptionLines.push("", event.details);
  }
  if (event.link) {
    descriptionLines.push("", `Link: ${event.link}`);
  }

  const res = await fetch(`${getNotemateUrl()}/api/kanban/boards/${encodeURIComponent(boardId)}/cards`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title,
      column: column?.trim() || undefined,
      tags: ["eventmate", event.source, event.severity],
      description: descriptionLines.join("\n"),
    }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Notemate Fehler (${res.status}): ${errText || "Karte konnte nicht erstellt werden"}`);
  }

  await updateEventStatus(event.id, "acknowledged", `${getNotemateUrl()}/?kanban=${encodeURIComponent(boardId)}`);
  return { cardTitle: title, boardId };
}
