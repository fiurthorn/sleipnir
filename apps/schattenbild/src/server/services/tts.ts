/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { computeTtsHash, readTtsCache, writeTtsCache } from "./storage.ts";

export const SUPERTONIC_VOICES = [
  { id: "F1", name: "F1 (Weiblich 1)", gender: "female" },
  { id: "F2", name: "F2 (Weiblich 2)", gender: "female" },
  { id: "F3", name: "F3 (Weiblich 3)", gender: "female" },
  { id: "F4", name: "F4 (Weiblich 4)", gender: "female" },
  { id: "F5", name: "F5 (Weiblich 5)", gender: "female" },
  { id: "M1", name: "M1 (Männlich 1)", gender: "male" },
  { id: "M2", name: "M2 (Männlich 2)", gender: "male" },
  { id: "M3", name: "M3 (Männlich 3)", gender: "male" },
  { id: "M4", name: "M4 (Männlich 4)", gender: "male" },
  { id: "M5", name: "M5 (Männlich 5)", gender: "male" },
];

let cachedBaseUrl = "";
const inflightMap = new Map<string, Promise<Uint8Array>>();

export async function resolveSupertonicUrl(forceProbe = false): Promise<{ url: string; available: boolean }> {
  const explicit = Deno.env.get("SUPERTONIC_URL")?.trim();
  if (explicit) {
    const clean = explicit.replace(/\/+$/, "");
    if (!forceProbe) return { url: clean, available: true };
    try {
      const res = await fetch(`${clean}/health`, { signal: AbortSignal.timeout(1500) });
      return { url: clean, available: res.ok };
    } catch {
      return { url: clean, available: false };
    }
  }

  const candidates = [
    cachedBaseUrl,
    "http://127.0.0.1:8088",
    "http://host.containers.internal:8088",
    "http://host.docker.internal:8088",
    "http://supertonic:8088",
  ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

  for (const url of candidates) {
    try {
      const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1200) });
      if (res.ok) {
        cachedBaseUrl = url;
        return { url, available: true };
      }
    } catch {
      // try next candidate
    }
  }
  return { url: cachedBaseUrl || "http://127.0.0.1:8088", available: false };
}

export async function synthesizeGermanSpeech(text: string, voice = "M1"): Promise<{
  bytes: Uint8Array;
  cacheHit: boolean;
}> {
  const hash = await computeTtsHash(voice, text);
  const cached = await readTtsCache(hash);
  if (cached) {
    return { bytes: cached, cacheHit: true };
  }

  const { url: baseUrl, available } = await resolveSupertonicUrl(false);
  if (!available && !Deno.env.get("SUPERTONIC_URL")?.trim()) {
    throw new Error("Supertonic V3 ist lokal nicht erreichbar (Port 8088).");
  }

  let promise = inflightMap.get(hash);
  if (!promise) {
    promise = (async () => {
      const res = await fetch(`${baseUrl}/synthesize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          lang: "de",
          voice,
          normalize: true,
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(`Supertonic-Fehler (${res.status}): ${msg.slice(0, 180)}`);
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      await writeTtsCache(hash, bytes).catch(() => {});
      return bytes;
    })().finally(() => {
      inflightMap.delete(hash);
    });
    inflightMap.set(hash, promise);
  }

  const bytes = await promise;
  return { bytes, cacheHit: false };
}
