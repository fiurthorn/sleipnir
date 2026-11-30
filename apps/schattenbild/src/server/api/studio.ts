/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { Hono } from "hono";
import { z } from "zod";
import { getAvailableTextModels, runStudioAssistant } from "../services/ai.ts";
import { applyPronunciationLexicon, parseEpisodeMarkdown, parseScriptSegments } from "../services/parser.ts";
import {
  applyVoiceTempoAndPitch,
  buildAssContent,
  buildSrtContent,
  buildStitchedWav,
  encodeWavToMp3WithOptionalAtmo,
  extractWavPcmData,
  type Mp4ProgressInfo,
  renderMp4Video,
  renderThumbnailJpg,
  resolveExistingAtmoPath,
  resolveExistingLoopPaths,
  type TimelineSubtitleCue,
} from "../services/renderer.ts";
import {
  deleteEpisode,
  deleteEpisodeExportFile,
  deleteMediaAsset,
  getDirs,
  getEpisode,
  listEpisodeExports,
  listEpisodes,
  listMediaAssets,
  loadLexicon,
  readEpisodeExportFile,
  saveEpisodeExportFile,
  saveEpisodeRaw,
  saveLexicon,
  saveMediaAsset,
} from "../services/storage.ts";
import { resolveSupertonicUrl, SUPERTONIC_VOICES, synthesizeGermanSpeech } from "../services/tts.ts";

export const studioApi = new Hono();

studioApi.get("/config", async (c) => {
  const tts = await resolveSupertonicUrl(true);
  return c.json({
    ttsAvailable: tts.available,
    ttsUrl: tts.url,
    voices: SUPERTONIC_VOICES,
    models: getAvailableTextModels(),
  });
});

// Episodes CRUD
studioApi.get("/episodes", async (c) => {
  const episodes = await listEpisodes();
  return c.json({ episodes });
});

studioApi.get("/episodes/:id", async (c) => {
  const ep = await getEpisode(c.req.param("id"));
  if (!ep) return c.json({ error: "Episode nicht gefunden" }, 404);
  const lexicon = await loadLexicon();
  const parsed = parseScriptSegments(ep.body, lexicon);
  return c.json({ episode: ep, parsed });
});

const saveEpisodeBodySchema = z.object({
  id: z.string().optional(),
  rawMarkdown: z.string().min(1),
});

studioApi.post("/episodes", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = saveEpisodeBodySchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Ungültige Episoden-Daten" }, 400);

  const saved = await saveEpisodeRaw(parsed.data.id ?? "", parsed.data.rawMarkdown);
  const lexicon = await loadLexicon();
  const script = parseScriptSegments(saved.body, lexicon);
  return c.json({ episode: saved, parsed: script });
});

studioApi.delete("/episodes/:id", async (c) => {
  const deleted = await deleteEpisode(c.req.param("id"));
  return deleted ? c.json({ ok: true }) : c.json({ error: "Episode nicht gefunden" }, 404);
});

const parsePreviewBodySchema = z.object({
  rawMarkdown: z.string(),
});

studioApi.post("/parse", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = parsePreviewBodySchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Ungültiger Text" }, 400);

  const lexicon = await loadLexicon();
  const ep = parseEpisodeMarkdown(parsed.data.rawMarkdown);
  const script = parseScriptSegments(ep.body, lexicon);
  return c.json({ meta: ep.meta, parsed: script });
});

// Global Pronunciation Lexicon
studioApi.get("/lexicon", async (c) => {
  const entries = await loadLexicon();
  return c.json({ entries });
});

const saveLexiconBodySchema = z.object({
  entries: z.array(
    z.object({
      id: z.string().optional(),
      pattern: z.string(),
      replacement: z.string(),
      isRegex: z.boolean().optional(),
      caseSensitive: z.boolean().optional(),
      note: z.string().optional(),
    }),
  ),
});

studioApi.put("/lexicon", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = saveLexiconBodySchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Ungültiges Lexikon-Format" }, 400);

  const entries = await saveLexicon(
    parsed.data.entries.map((e) => ({
      id: e.id || "",
      pattern: e.pattern,
      replacement: e.replacement,
      isRegex: e.isRegex,
      caseSensitive: e.caseSensitive,
      note: e.note,
    })),
  );
  return c.json({ entries });
});

// TTS Preview (line / selection through global lexicon & inline disambiguation)
const ttsPreviewBodySchema = z.object({
  text: z.string().trim().min(1).max(2000),
  voice: z.string().trim().min(1).max(32).default("M1"),
  applyLexicon: z.boolean().default(true),
});

studioApi.post("/tts/preview", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ttsPreviewBodySchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Ungültige TTS-Anfrage" }, 400);

  let speakText = parsed.data.text
    .replace(/\[(\d+(?:[.,]\d+)?)\s*(?:ms|s)\]/gi, " ")
    .replace(/\{([^{}|\n]+)\|([^{}|\n]+)\}/g, (_m, _orig: string, spoken: string) => spoken.trim())
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  if (parsed.data.applyLexicon) {
    const lexicon = await loadLexicon();
    speakText = applyPronunciationLexicon(speakText, lexicon);
  }

  if (!/[\p{L}\p{N}]/u.test(speakText)) {
    return c.json({ error: "Kein sprechbarer Text im markierten Bereich." }, 400);
  }

  try {
    const result = await synthesizeGermanSpeech(speakText, parsed.data.voice);
    return new Response(result.bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "no-store",
        "X-TTS-Cache": result.cacheHit ? "HIT" : "MISS",
        "X-TTS-Resolved-Text": encodeURIComponent(speakText),
      },
    });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "TTS-Fehler" }, 502);
  }
});

// Phase 2: AI Assistant (Story Workshop & Lektorat)
const aiAssistBodySchema = z.object({
  mode: z.enum(["workshop", "lektor"]),
  modelId: z.string().optional(),
  rawMarkdown: z.string().default(""),
  selection: z.string().optional(),
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().min(1),
    }),
  ).min(1),
});

studioApi.post("/ai/assist", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = aiAssistBodySchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Ungültige KI-Anfrage" }, 400);

  try {
    const reply = await runStudioAssistant(parsed.data);
    return c.json({ reply });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "KI-Fehler" }, 502);
  }
});

// Phase 3 & 4: Render Jobs (2-Minuten-Vormischung, Voll-Audio MP3, MP4 Video + SRT/ASS Subtitles)
type StudioRenderMode = "preview2m" | "full_audio" | "preview2m_video" | "full_video";

interface StudioRenderJob {
  id: string;
  episodeId: string;
  mode: StudioRenderMode;
  status: "running" | "done" | "error";
  phase: "synthesizing" | "mixing" | "video" | "done" | "error";
  doneSegments: number;
  totalSegments: number;
  durationSec: number;
  audioFile: string;
  videoFile: string;
  videoProgress?: Mp4ProgressInfo;
  error?: string;
  createdAt: number;
}

const renderJobs = new Map<string, StudioRenderJob>();

function pruneExpiredRenderJobs(): void {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [id, job] of renderJobs.entries()) {
    if (job.createdAt < cutoff) renderJobs.delete(id);
  }
}

const renderBodySchema = z.object({
  mode: z.enum(["preview2m", "full_audio", "preview2m_video", "full_video"]).default("preview2m"),
});

studioApi.post("/episodes/:id/render", async (c) => {
  pruneExpiredRenderJobs();
  const ep = await getEpisode(c.req.param("id"));
  if (!ep) return c.json({ error: "Episode nicht gefunden" }, 404);

  const body = await c.req.json().catch(() => ({}));
  const parsedBody = renderBodySchema.safeParse(body);
  if (!parsedBody.success) return c.json({ error: "Ungültiger Render-Modus" }, 400);

  const tts = await resolveSupertonicUrl(true);
  if (!tts.available) return c.json({ error: "Supertonic V3 ist lokal nicht erreichbar (Port 8088)." }, 502);

  const lexicon = await loadLexicon();
  const script = parseScriptSegments(ep.body, lexicon);
  if (script.segments.length === 0) {
    return c.json({ error: "Keine sprechbaren Segmente im Skript gefunden." }, 400);
  }

  const mode = parsedBody.data.mode;
  const isPreview = mode === "preview2m" || mode === "preview2m_video";
  const wantsVideo = mode === "preview2m_video" || mode === "full_video";
  let segments = script.segments;
  if (isPreview) {
    const capped = [];
    let accSec = 0;
    for (const seg of script.segments) {
      capped.push(seg);
      accSec += seg.estimatedSeconds;
      if (accSec >= 120) break;
    }
    segments = capped;
  }

  const jobId = crypto.randomUUID().slice(0, 12);
  const audioFileName = isPreview ? "preview-2m.mp3" : "full-audio.mp3";
  const videoFileName = isPreview ? "preview-2m.mp4" : "full-video.mp4";
  const job: StudioRenderJob = {
    id: jobId,
    episodeId: ep.id,
    mode,
    status: "running",
    phase: "synthesizing",
    doneSegments: 0,
    totalSegments: segments.length,
    durationSec: 0,
    audioFile: audioFileName,
    videoFile: wantsVideo ? videoFileName : "",
    createdAt: Date.now(),
  };
  renderJobs.set(jobId, job);

  (async () => {
    const pcmSegments: { pcm: Uint8Array; pauseAfterMs: number }[] = [];
    const cues: TimelineSubtitleCue[] = [];
    let cursorMs = 0;
    let sampleRate = 44100;
    let numChannels = 1;
    let bitsPerSample = 16;

    try {
      for (const seg of segments) {
        const fig = ep.meta.figuren[seg.speaker];
        const voice = fig?.stimme || "M1";
        const tempo = fig?.tempo ?? 1.0;
        const pitch = fig?.pitch ?? 0;

        const synth = await synthesizeGermanSpeech(seg.ttsText, voice);
        const processedWav = await applyVoiceTempoAndPitch(synth.bytes, tempo, pitch);
        const pcmInfo = extractWavPcmData(processedWav);
        if (pcmInfo) {
          sampleRate = pcmInfo.sampleRate;
          numChannels = pcmInfo.numChannels;
          bitsPerSample = pcmInfo.bitsPerSample;
          pcmSegments.push({ pcm: pcmInfo.pcm, pauseAfterMs: seg.pauseAfterMs });
          cues.push({
            index: cues.length,
            startMs: cursorMs,
            endMs: cursorMs + pcmInfo.durationMs,
            speaker: seg.speaker,
            text: seg.subtitleText,
            sceneTag: seg.sceneTag,
          });
          cursorMs += pcmInfo.durationMs + seg.pauseAfterMs;
        }
        job.doneSegments += 1;
      }

      if (pcmSegments.length === 0) throw new Error("Keine Audio-Segmente erzeugt.");
      job.phase = "mixing";
      job.durationSec = Math.round(cursorMs / 1000);

      const stitchedWav = buildStitchedWav(pcmSegments, sampleRate, numChannels, bitsPerSample);
      const atmoPath = await resolveExistingAtmoPath(getDirs().atmoDir, ep.meta.atmo_audio);
      const { mp3Bytes } = await encodeWavToMp3WithOptionalAtmo(stitchedWav, atmoPath);

      const finalAudioBytes = mp3Bytes ?? stitchedWav;
      const finalAudioExt: "mp3" | "wav" = mp3Bytes ? "mp3" : "wav";
      if (mp3Bytes) {
        await saveEpisodeExportFile(ep.id, audioFileName, mp3Bytes);
      } else {
        const wavName = audioFileName.replace(/\.mp3$/i, ".wav");
        job.audioFile = wavName;
        await saveEpisodeExportFile(ep.id, wavName, stitchedWav);
      }

      const srtText = buildSrtContent(cues);
      const assText = buildAssContent(cues, ep.meta.titel, ep.meta.figuren);
      const subPrefix = isPreview ? "preview-2m" : "full";
      await saveEpisodeExportFile(ep.id, `${subPrefix}.srt`, new TextEncoder().encode(srtText));
      await saveEpisodeExportFile(ep.id, `${subPrefix}.ass`, new TextEncoder().encode(assText));

      if (wantsVideo) {
        job.phase = "video";
        const loopPaths = await resolveExistingLoopPaths(getDirs().loopsDir, ep.meta.video_loops);
        const mp4Bytes = await renderMp4Video({
          audioBytes: finalAudioBytes,
          audioExt: finalAudioExt,
          assText,
          durationSec: Math.max(2, cursorMs / 1000),
          loopPaths,
          onProgress: (info) => {
            job.videoProgress = info;
          },
        });
        await saveEpisodeExportFile(ep.id, videoFileName, mp4Bytes);
      }

      job.phase = "done";
      job.status = "done";
    } catch (err) {
      job.phase = "error";
      job.status = "error";
      job.error = err instanceof Error ? err.message : "Render-Fehler";
    }
  })();

  return c.json({ jobId, totalSegments: segments.length }, 202);
});

studioApi.get("/episodes/:id/render/:jobId", (c) => {
  const job = renderJobs.get(c.req.param("jobId"));
  if (!job || job.episodeId !== c.req.param("id")) {
    return c.json({ error: "Render-Job nicht gefunden" }, 404);
  }
  const percent = job.totalSegments > 0 ? Math.round((job.doneSegments / job.totalSegments) * 100) : 0;
  return c.json({
    jobId: job.id,
    mode: job.mode,
    status: job.status,
    phase: job.phase,
    doneSegments: job.doneSegments,
    totalSegments: job.totalSegments,
    percent,
    durationSec: job.durationSec,
    audioFile: job.audioFile,
    videoFile: job.videoFile,
    videoProgress: job.videoProgress || null,
    error: job.error || "",
  });
});

studioApi.get("/episodes/:id/exports", async (c) => {
  const files = await listEpisodeExports(c.req.param("id"));
  return c.json({ files });
});

studioApi.get("/episodes/:id/exports/:file", async (c) => {
  const fileName = c.req.param("file");
  const bytes = await readEpisodeExportFile(c.req.param("id"), fileName);
  if (!bytes) return c.json({ error: "Export-Datei nicht gefunden" }, 404);

  const lower = fileName.toLowerCase();
  const contentType = lower.endsWith(".mp3")
    ? "audio/mpeg"
    : lower.endsWith(".wav")
    ? "audio/wav"
    : lower.endsWith(".mp4")
    ? "video/mp4"
    : lower.endsWith(".jpg") || lower.endsWith(".jpeg")
    ? "image/jpeg"
    : lower.endsWith(".png")
    ? "image/png"
    : lower.endsWith(".webp")
    ? "image/webp"
    : "text/plain; charset=utf-8";

  const download = c.req.query("download") === "1";
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
  };
  if (download) {
    headers["Content-Disposition"] = `attachment; filename="${fileName}"`;
  }
  return new Response(bytes as unknown as BodyInit, { status: 200, headers });
});

// Media Assets (Atmo audio & Video loops)
studioApi.get("/media", async (c) => {
  const [atmo, loops] = await Promise.all([listMediaAssets("atmo"), listMediaAssets("loops")]);
  return c.json({ atmo, loops });
});

studioApi.post("/media/:kind", async (c) => {
  const kind = c.req.param("kind");
  if (kind !== "atmo" && kind !== "loops") {
    return c.json({ error: "Ungültiger Medien-Typ" }, 400);
  }
  const form = await c.req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return c.json({ error: "Keine Datei übergeben" }, 400);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const savedName = await saveMediaAsset(kind, file.name, bytes);
  return c.json({ fileName: savedName, sizeBytes: bytes.length });
});

studioApi.delete("/episodes/:id/exports/:file", async (c) => {
  const ok = await deleteEpisodeExportFile(c.req.param("id"), c.req.param("file"));
  if (!ok) return c.json({ error: "Export-Datei nicht gefunden" }, 404);
  return c.json({ ok: true });
});

studioApi.post("/episodes/:id/thumbnail", async (c) => {
  const ep = await getEpisode(c.req.param("id"));
  if (!ep) return c.json({ error: "Episode nicht gefunden" }, 404);

  const form = await c.req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return c.json({ error: "Kein Hintergrundbild übergeben" }, 400);
  }
  const extMatch = file.name.toLowerCase().match(/\.(jpg|jpeg|png|webp)$/);
  if (!extMatch) {
    return c.json({ error: "Nur JPG, PNG oder WebP erlaubt" }, 400);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const jpgBytes = await renderThumbnailJpg({
    imageBytes: bytes,
    imageExt: extMatch[1],
    titel: ep.meta.titel,
    serie: ep.meta.serie,
    kicker: String(form?.get("kicker") || ""),
    headline: String(form?.get("headline") || ""),
    subline: String(form?.get("subline") || ""),
  });
  await saveEpisodeExportFile(ep.id, "thumbnail.jpg", jpgBytes);
  return c.json({ fileName: "thumbnail.jpg", sizeBytes: jpgBytes.length });
});

studioApi.delete("/media/:kind/:file", async (c) => {
  const kind = c.req.param("kind");
  if (kind !== "atmo" && kind !== "loops") {
    return c.json({ error: "Ungültiger Medien-Typ" }, 400);
  }
  const ok = await deleteMediaAsset(kind, c.req.param("file"));
  if (!ok) return c.json({ error: "Medien-Datei nicht gefunden" }, 404);
  return c.json({ ok: true });
});
