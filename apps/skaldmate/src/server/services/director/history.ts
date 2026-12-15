/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { generateText } from "ai";
import type { Location, SessionMessage, StorySession } from "../types.ts";
import { resolveTextModel } from "./model.ts";

export function formatMessagesList(messages: SessionMessage[]): string {
  return messages
    .map((m) => {
      if (m.kind === "image") return `[Szene-Bild: ${m.imagePrompt ?? ""}]`;
      return `${m.speakerName}: ${m.content}`;
    })
    .join("\n");
}

export function formatHistoryForPrompt(session: StorySession, keepRecent = 12): string {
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

export function formatMessagesForCompression(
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

export async function compressSessionHistoryIfNeeded(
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

export function resolveLocationChain(locationId: string, allLocations: Location[]): Location[] {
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

export function getDirectlyConnectedLocations(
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
