/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { z } from "zod";
import {
  applyPronunciationLexicon,
  loadPronunciationEntries,
  lookupWiktionaryIpa,
  pronunciationEntrySchema,
  savePronunciationEntries,
  validateIpaAgainstPhonemeMap,
} from "../services/pronunciation.ts";
import { getPersona, getSession, listCharacters, listGameMasters, slugifyName } from "../services/storage.ts";
import {
  computeTtsCacheHash,
  readSessionAudioExportFile,
  readSessionAudioExportMeta,
  readTtsDiskCache,
  saveSessionAudioExport,
  writeTtsDiskCache,
} from "../services/tts-cache.ts";
import {
  getAllTtsStatuses,
  getPiperProvider,
  getTtsProvider,
  splitTtsTextChunks,
  stripDirectorInstructionsAndMarkdown,
  type TtsEngineId,
  type TtsQueuePriority,
} from "../services/tts.ts";
import type { TtsVoiceConfig } from "../services/types.ts";

const savePronunciationBodySchema = z.object({
  scope: z.enum(["global", "session"]).default("global"),
  scopeId: z.string().trim().max(120).optional(),
  entries: z.array(pronunciationEntrySchema),
});

const validateIpaBodySchema = z.object({
  ipa: z.string().trim().min(1).max(240),
  voice: z.string().trim().max(120).optional(),
});

const ttsSpeakBodySchema = z.object({
  text: z.string().trim().min(1).max(4000),
  engine: z.enum(["supertonic", "piper"]).default("supertonic"),
  voice: z.string().trim().min(1).max(120).default("F1"),
  speed: z.number().min(0.5).max(2.0).default(1.0),
  priority: z.enum(["high", "low"]).default("high"),
  sessionId: z.string().trim().max(120).optional(),
  applyLexicon: z.boolean().default(true),
});

const MAX_TTS_CACHE_ENTRIES = 30;
const ttsAudioCache = new Map<string, { bytes: Uint8Array; contentType: string }>();
const ttsInflight = new Map<string, Promise<{ bytes: Uint8Array; contentType: string }>>();

function setTtsCacheEntry(
  key: string,
  value: { bytes: Uint8Array; contentType: string },
): void {
  if (ttsAudioCache.has(key)) ttsAudioCache.delete(key);
  ttsAudioCache.set(key, value);
  if (ttsAudioCache.size > MAX_TTS_CACHE_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) ttsAudioCache.delete(oldestKey);
  }
}

async function getOrSynthesizeTts(
  engine: TtsEngineId,
  text: string,
  voice: string,
  speed: number,
  priority: TtsQueuePriority = "high",
  signal: AbortSignal | undefined = undefined,
): Promise<{ bytes: Uint8Array; contentType: string; cacheHit: boolean }> {
  const cacheScope = `${engine}|${voice}|${speed.toFixed(2)}`;
  const cacheKey = `${cacheScope}|${text}`;
  const cached = ttsAudioCache.get(cacheKey);
  if (cached) {
    setTtsCacheEntry(cacheKey, cached);
    return { ...cached, cacheHit: true };
  }

  const diskHash = await computeTtsCacheHash(cacheScope, text);
  const diskBytes = await readTtsDiskCache(diskHash);
  if (diskBytes) {
    const entry = { bytes: diskBytes, contentType: "audio/wav" };
    setTtsCacheEntry(cacheKey, entry);
    return { ...entry, cacheHit: true };
  }

  let inflight = ttsInflight.get(cacheKey);
  if (!inflight) {
    inflight = getTtsProvider(engine)
      .synthesize({ text, voice, speed, priority, signal })
      .then(async (result) => {
        setTtsCacheEntry(cacheKey, result);
        await writeTtsDiskCache(diskHash, result.bytes).catch(() => {});
        return result;
      })
      .finally(() => {
        ttsInflight.delete(cacheKey);
      });
    ttsInflight.set(cacheKey, inflight);
  }
  const audio = await inflight;
  return { ...audio, cacheHit: false };
}

function extractWavPcmData(wavBytes: Uint8Array): {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcm: Uint8Array;
} | null {
  if (wavBytes.length < 44) return null;
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  if (view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) {
    return null;
  }
  let sampleRate = 44100;
  let numChannels = 1;
  let bitsPerSample = 16;
  let offset = 12;
  while (offset + 8 <= wavBytes.length) {
    const chunkId = view.getUint32(offset, false);
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;
    if (chunkId === 0x666d7420 && bodyStart + 16 <= wavBytes.length) {
      numChannels = view.getUint16(bodyStart + 2, true);
      sampleRate = view.getUint32(bodyStart + 4, true);
      bitsPerSample = view.getUint16(bodyStart + 14, true);
    } else if (chunkId === 0x64617461) {
      const end = Math.min(wavBytes.length, bodyStart + chunkSize);
      return {
        sampleRate,
        numChannels,
        bitsPerSample,
        pcm: wavBytes.subarray(bodyStart, end),
      };
    }
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }
  return null;
}

function buildStitchedWav(
  segments: { pcm: Uint8Array; pauseAfterMs: number }[],
  sampleRate: number,
  numChannels: number,
  bitsPerSample: number,
): Uint8Array {
  const bytesPerSample = Math.max(1, bitsPerSample / 8);
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;

  let dataLength = 0;
  const silenceSizes = segments.map((seg) => {
    const samples = Math.round((sampleRate * seg.pauseAfterMs) / 1000);
    return samples * blockAlign;
  });
  for (let i = 0; i < segments.length; i++) {
    dataLength += segments[i].pcm.length + silenceSizes[i];
  }

  const out = new Uint8Array(44 + dataLength);
  const view = new DataView(out.buffer);
  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) out[off + i] = str.charCodeAt(i);
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataLength, true);

  let pos = 44;
  for (let i = 0; i < segments.length; i++) {
    out.set(segments[i].pcm, pos);
    pos += segments[i].pcm.length + silenceSizes[i];
  }
  return out;
}

async function convertWavToMp3(wavBytes: Uint8Array): Promise<Uint8Array | null> {
  const tmpWav = await Deno.makeTempFile({ prefix: "skald-tts-", suffix: ".wav" }).catch(() => "");
  const tmpMp3 = await Deno.makeTempFile({ prefix: "skald-tts-", suffix: ".mp3" }).catch(() => "");
  if (!tmpWav || !tmpMp3) {
    if (tmpWav) await Deno.remove(tmpWav).catch(() => {});
    if (tmpMp3) await Deno.remove(tmpMp3).catch(() => {});
    return null;
  }
  try {
    await Deno.writeFile(tmpWav, wavBytes);
    const cmd = new Deno.Command("ffmpeg", {
      args: ["-y", "-i", tmpWav, "-c:a", "libmp3lame", "-q:a", "3", tmpMp3],
      stdout: "null",
      stderr: "piped",
    });
    const output = await cmd.output();
    if (!output.success) return null;
    const mp3Bytes = await Deno.readFile(tmpMp3);
    return mp3Bytes.length > 0 ? mp3Bytes : null;
  } catch {
    return null;
  } finally {
    await Deno.remove(tmpWav).catch(() => {});
    await Deno.remove(tmpMp3).catch(() => {});
  }
}

interface AudioExportJob {
  id: string;
  sessionId: string;
  status: "running" | "done" | "error";
  phase: "synthesizing" | "encoding" | "done" | "error";
  doneChunks: number;
  totalChunks: number;
  fileName: string;
  contentType: string;
  bytes?: Uint8Array;
  error?: string;
  createdAt: number;
}

const audioExportJobs = new Map<string, AudioExportJob>();

function pruneExpiredAudioExportJobs(): void {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, job] of audioExportJobs.entries()) {
    if (job.createdAt < cutoff) audioExportJobs.delete(id);
  }
}

function resamplePcm16Mono(
  pcm: Uint8Array,
  srcRate: number,
  srcChannels: number,
  dstRate: number,
): Uint8Array {
  if (srcRate === dstRate && srcChannels === 1) return pcm;
  const bytesPerFrame = 2 * Math.max(1, srcChannels);
  const srcFrames = Math.floor(pcm.length / bytesPerFrame);
  if (srcFrames === 0) return new Uint8Array(0);

  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const readMono = (frameIdx: number): number => {
    const clamped = Math.min(srcFrames - 1, Math.max(0, frameIdx));
    if (srcChannels === 1) return view.getInt16(clamped * 2, true);
    let sum = 0;
    for (let ch = 0; ch < srcChannels; ch++) {
      sum += view.getInt16(clamped * bytesPerFrame + ch * 2, true);
    }
    return sum / srcChannels;
  };

  const dstFrames = Math.max(1, Math.round((srcFrames * dstRate) / srcRate));
  const out = new Uint8Array(dstFrames * 2);
  const outView = new DataView(out.buffer);
  const ratio = srcRate / dstRate;

  for (let i = 0; i < dstFrames; i++) {
    const srcPos = i * ratio;
    const i0 = Math.floor(srcPos);
    const frac = srcPos - i0;
    const s0 = readMono(i0);
    const s1 = readMono(i0 + 1);
    const sample = Math.max(-32768, Math.min(32767, Math.round(s0 + (s1 - s0) * frac)));
    outView.setInt16(i * 2, sample, true);
  }
  return out;
}

export const ttsRoutes = new Hono();

ttsRoutes.get("/tts/status", async (c) => {
  const engines = await getAllTtsStatuses(true);
  return c.json({
    available: engines.supertonic.available,
    url: engines.supertonic.url,
    voices: engines.supertonic.voices,
    engines,
  });
});

ttsRoutes.get("/tts/pronunciation", async (c) => {
  const scopeId = c.req.query("scopeId")?.trim() || undefined;
  const entries = await loadPronunciationEntries(scopeId);
  return c.json({ entries });
});

ttsRoutes.put("/tts/pronunciation", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = savePronunciationBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Ungültige Aussprache-Einträge" }, 400);
  }
  try {
    const saved = await savePronunciationEntries(
      parsed.data.entries,
      parsed.data.scope,
      parsed.data.scopeId,
    );
    return c.json({ entries: saved });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Speichern fehlgeschlagen" }, 400);
  }
});

ttsRoutes.post("/tts/pronunciation/validate", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = validateIpaBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Ungültige IPA-Anfrage" }, 400);
  }
  const inventory = await getPiperProvider().getPhonemeInventory(parsed.data.voice);
  const result = validateIpaAgainstPhonemeMap(parsed.data.ipa, inventory);
  return c.json({
    ...result,
    phonemeMapAvailable: Boolean(inventory),
  });
});

ttsRoutes.get("/tts/ipa-lookup", async (c) => {
  const term = c.req.query("term")?.trim() || "";
  const language = c.req.query("language")?.trim() || "de";
  if (!term) return c.json({ error: "Suchbegriff fehlt" }, 400);
  const result = await lookupWiktionaryIpa(term, language);
  return c.json(result);
});

ttsRoutes.post("/sessions/:id/export-audio", async (c) => {
  pruneExpiredAudioExportJobs();
  const session = await getSession(c.req.param("id"));
  if (!session) return c.json({ error: "Session nicht gefunden" }, 404);

  const reqBody = (await c.req.json().catch(() => ({}))) as {
    engine?: string;
    piperVoice?: string;
  };
  const fallbackEngine: TtsEngineId = reqBody?.engine === "piper" ? "piper" : "supertonic";

  const [allChars, allGms, persona, lexicon, piperVoices] = await Promise.all([
    listCharacters(),
    listGameMasters(),
    session.personaId ? getPersona(session.personaId) : Promise.resolve(null),
    loadPronunciationEntries(session.id),
    getTtsProvider("piper").listVoices(false),
  ]);
  const charById = new Map<string, { voiceGender?: string; ttsVoice?: TtsVoiceConfig }>();
  for (const ch of [...allChars, ...(session.sessionCharacters ?? [])]) {
    charById.set(ch.id, ch);
  }
  const gmById = new Map(allGms.map((g) => [g.id, g]));

  const femalePool = ["F1", "F2", "F3", "F4", "F5"];
  const malePool = ["M1", "M2", "M3", "M4", "M5"];
  const assignedVoice = new Map<string, string>();
  let femaleIdx = 0;
  let maleIdx = 0;
  const defaultPiperVoice = reqBody?.piperVoice?.trim() || piperVoices[0]?.id || "de_DE-thorsten-medium";

  const pickSpeakerConfig = (msg: {
    kind: string;
    speakerId?: string;
    speakerName: string;
  }): { engine: TtsEngineId; voice: string; speed: number } => {
    let explicit: TtsVoiceConfig | undefined;
    let gender = "male";
    if (msg.kind === "narrator") {
      const gm = gmById.get(msg.speakerId || session.gameMasterId);
      explicit = gm?.ttsVoice;
      gender = gm?.voiceGender || "male";
    } else if (msg.kind === "user") {
      explicit = persona?.ttsVoice;
      gender = persona?.voiceGender || "male";
    } else {
      const ch = charById.get(msg.speakerId || "");
      explicit = ch?.ttsVoice;
      gender = ch?.voiceGender || "female";
    }

    if (explicit && (explicit.engine === "piper" || explicit.engine === "supertonic") && explicit.voice) {
      return { engine: explicit.engine, voice: explicit.voice, speed: explicit.speed || 1.0 };
    }

    if (fallbackEngine === "piper") {
      return { engine: "piper", voice: defaultPiperVoice, speed: 1.0 };
    }

    const key = msg.kind === "narrator"
      ? `gm:${msg.speakerId || session.gameMasterId}`
      : msg.kind === "user"
      ? `user:${msg.speakerId || "player"}`
      : `char:${msg.speakerId || msg.speakerName}`;
    const existing = assignedVoice.get(key);
    if (existing) return { engine: "supertonic", voice: existing, speed: 1.0 };

    const voice = gender === "female" ? femalePool[femaleIdx++ % femalePool.length] : malePool[maleIdx++ % malePool.length];
    assignedVoice.set(key, voice);
    return { engine: "supertonic", voice, speed: 1.0 };
  };

  const isSceneStateNote = (m: { kind: string; content: string }) => m.kind === "narrator" && m.content.trimStart().startsWith("Szenenzustand:");
  const speakable = session.messages.filter(
    (m) => m.kind !== "image" && !isSceneStateNote(m) && m.content.trim().length > 0,
  );
  if (speakable.length === 0) {
    return c.json({ error: "Keine vorlesbaren Nachrichten in dieser Session." }, 400);
  }

  const tasks: { engine: TtsEngineId; text: string; voice: string; speed: number; pauseAfterMs: number }[] = [];
  for (let mIdx = 0; mIdx < speakable.length; mIdx++) {
    const msg = speakable[mIdx];
    const nextMsg = speakable[mIdx + 1];
    const cfg = pickSpeakerConfig(msg);
    const chunks = splitTtsTextChunks(msg.content, 200);
    for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
      const isLastChunkOfMsg = cIdx === chunks.length - 1;
      let pauseAfterMs = 180;
      if (isLastChunkOfMsg) {
        if (!nextMsg) pauseAfterMs = 400;
        else if (nextMsg.speakerName === msg.speakerName) pauseAfterMs = 350;
        else pauseAfterMs = 650;
      }
      const spokenChunk = applyPronunciationLexicon(chunks[cIdx], lexicon, cfg.engine);
      tasks.push({
        engine: cfg.engine,
        text: spokenChunk,
        voice: cfg.voice,
        speed: cfg.speed,
        pauseAfterMs,
      });
    }
  }

  if (tasks.length === 0) {
    return c.json({ error: "Keine vorlesbaren Text-Blöcke gefunden." }, 400);
  }

  const usedEngines = Array.from(new Set(tasks.map((t) => t.engine)));
  for (const eng of usedEngines) {
    const prov = getTtsProvider(eng);
    const { available } = await prov.checkHealth(true);
    if (!available) {
      return c.json({ error: `${prov.label} ist lokal nicht erreichbar.` }, 502);
    }
  }

  const jobId = crypto.randomUUID().slice(0, 12);
  const safeBaseName = slugifyName(session.title || session.id) || session.id;
  const job: AudioExportJob = {
    id: jobId,
    sessionId: session.id,
    status: "running",
    phase: "synthesizing",
    doneChunks: 0,
    totalChunks: tasks.length,
    fileName: `${safeBaseName}.mp3`,
    contentType: "audio/mpeg",
    createdAt: Date.now(),
  };
  audioExportJobs.set(jobId, job);

  (async () => {
    const rawSegments: {
      pcm: Uint8Array;
      sampleRate: number;
      numChannels: number;
      bitsPerSample: number;
      pauseAfterMs: number;
    }[] = [];

    try {
      for (const task of tasks) {
        const audio = await getOrSynthesizeTts(task.engine, task.text, task.voice, task.speed, "low");
        const parsedWav = extractWavPcmData(audio.bytes);
        if (parsedWav) {
          rawSegments.push({ ...parsedWav, pauseAfterMs: task.pauseAfterMs });
        }
        job.doneChunks += 1;
      }

      if (rawSegments.length === 0) {
        throw new Error("Konnte keine gültigen Audio-Segmente erzeugen.");
      }

      const targetRate = Math.max(...rawSegments.map((s) => s.sampleRate));
      const allSameFormat = rawSegments.every(
        (s) => s.sampleRate === targetRate && s.numChannels === rawSegments[0].numChannels && s.bitsPerSample === 16,
      );
      const pcmSegments = allSameFormat ? rawSegments.map((s) => ({ pcm: s.pcm, pauseAfterMs: s.pauseAfterMs })) : rawSegments.map((s) => ({
        pcm: resamplePcm16Mono(s.pcm, s.sampleRate, s.numChannels, targetRate),
        pauseAfterMs: s.pauseAfterMs,
      }));
      const outChannels = allSameFormat ? rawSegments[0].numChannels : 1;

      job.phase = "encoding";
      const stitchedWav = buildStitchedWav(pcmSegments, targetRate, outChannels, 16);
      const mp3Bytes = await convertWavToMp3(stitchedWav);
      if (mp3Bytes) {
        job.bytes = mp3Bytes;
        job.contentType = "audio/mpeg";
        job.fileName = `${safeBaseName}.mp3`;
      } else {
        job.bytes = stitchedWav;
        job.contentType = "audio/wav";
        job.fileName = `${safeBaseName}.wav`;
      }
      await saveSessionAudioExport(session.id, job.fileName, job.contentType, job.bytes);
      job.phase = "done";
      job.status = "done";
    } catch (err) {
      job.phase = "error";
      job.status = "error";
      job.error = err instanceof Error ? err.message : "Audio-Export fehlgeschlagen";
    }
  })();

  return c.json({ jobId, totalChunks: tasks.length }, 202);
});

ttsRoutes.get("/sessions/:id/export-audio/latest", async (c) => {
  const sessionId = c.req.param("id");
  if (c.req.query("meta") === "1") {
    const meta = await readSessionAudioExportMeta(sessionId);
    if (!meta) return c.json({ available: false });
    return c.json({ available: true, ...meta });
  }
  const exported = await readSessionAudioExportFile(sessionId);
  if (!exported) {
    return c.json({ error: "Noch kein gespeicherter Audio-Export vorhanden" }, 404);
  }
  return new Response(exported.bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": exported.meta.contentType,
      "Content-Disposition": `attachment; filename="${exported.meta.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
});

ttsRoutes.get("/sessions/:id/export-audio/:jobId", (c) => {
  const job = audioExportJobs.get(c.req.param("jobId"));
  if (!job || job.sessionId !== c.req.param("id")) {
    return c.json({ error: "Export-Job nicht gefunden" }, 404);
  }
  const percent = job.totalChunks > 0 ? Math.round((job.doneChunks / job.totalChunks) * 100) : 0;
  return c.json({
    jobId: job.id,
    status: job.status,
    phase: job.phase,
    doneChunks: job.doneChunks,
    totalChunks: job.totalChunks,
    percent,
    fileName: job.fileName,
    error: job.error || "",
  });
});

ttsRoutes.get("/sessions/:id/export-audio/:jobId/download", (c) => {
  const job = audioExportJobs.get(c.req.param("jobId"));
  if (!job || job.sessionId !== c.req.param("id")) {
    return c.json({ error: "Export-Job nicht gefunden" }, 404);
  }
  if (job.status !== "done" || !job.bytes) {
    return c.json({ error: job.error || "Audio noch nicht fertig" }, 409);
  }
  const bytes = job.bytes;
  setTimeout(() => audioExportJobs.delete(job.id), 30000);
  return new Response(bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": job.contentType,
      "Content-Disposition": `attachment; filename="${job.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
});

ttsRoutes.post("/tts/speak", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ttsSpeakBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Ungültige TTS-Anfrage" }, 400);
  }

  const { text, engine, voice, speed, priority, sessionId, applyLexicon } = parsed.data;
  const cleaned = stripDirectorInstructionsAndMarkdown(text);
  if (!cleaned) {
    return c.json({ error: "Kein vorlesbarer Text nach Bereinigung" }, 400);
  }

  let spokenText = cleaned;
  if (applyLexicon) {
    const lexicon = await loadPronunciationEntries(sessionId);
    spokenText = applyPronunciationLexicon(cleaned, lexicon, engine);
  }

  try {
    const audio = await getOrSynthesizeTts(
      engine,
      spokenText,
      voice,
      speed,
      priority,
      c.req.raw.signal,
    );
    return new Response(audio.bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": audio.contentType,
        "Cache-Control": "public, max-age=3600",
        "X-TTS-Cache": audio.cacheHit ? "HIT" : "MISS",
        "X-TTS-Engine": engine,
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return c.body(null, 499 as unknown as 400);
    }
    return c.json({ error: err instanceof Error ? err.message : `${engine} nicht erreichbar` }, 502);
  }
});
