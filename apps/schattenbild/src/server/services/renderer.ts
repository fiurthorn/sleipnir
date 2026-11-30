/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { join } from "@std/path";
import type { FigureProfile } from "./types.ts";

export interface WavPcmInfo {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcm: Uint8Array;
  durationMs: number;
}

export interface TimelineSubtitleCue {
  index: number;
  startMs: number;
  endMs: number;
  speaker: string;
  text: string;
  sceneTag: string;
}

export function extractWavPcmData(wavBytes: Uint8Array): WavPcmInfo | null {
  if (wavBytes.length < 44) return null;
  const view = new DataView(wavBytes.buffer, bytesOffset(wavBytes), wavBytes.byteLength);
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
      const pcm = wavBytes.subarray(bodyStart, end);
      const blockAlign = Math.max(1, numChannels * Math.max(1, bitsPerSample / 8));
      const durationMs = Math.round((pcm.length / blockAlign / sampleRate) * 1000);
      return { sampleRate, numChannels, bitsPerSample, pcm, durationMs };
    }
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }
  return null;
}

function bytesOffset(b: Uint8Array): number {
  return b.byteOffset;
}

export function buildStitchedWav(
  segments: { pcm: Uint8Array; pauseAfterMs: number }[],
  sampleRate: number,
  numChannels: number,
  bitsPerSample: number,
): Uint8Array {
  const bytesPerSample = Math.max(1, bitsPerSample / 8);
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;

  let dataLength = 0;
  const silenceSizes = segments.map((seg) => Math.round((sampleRate * seg.pauseAfterMs) / 1000) * blockAlign);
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

function formatSrtTime(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3600000);
  const m = Math.floor((clamped % 3600000) / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const rem = clamped % 1000;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${String(rem).padStart(3, "0")}`;
}

function formatAssTime(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3600000);
  const m = Math.floor((clamped % 3600000) / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const cs = Math.floor((clamped % 1000) / 10);
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

export function buildSrtContent(cues: TimelineSubtitleCue[]): string {
  return cues
    .map((cue, idx) =>
      [
        String(idx + 1),
        `${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}`,
        `${cue.speaker}: ${cue.text}`,
      ].join("\n")
    )
    .join("\n\n") + "\n";
}

export function buildAssContent(
  cues: TimelineSubtitleCue[],
  title: string,
  figures: Record<string, FigureProfile> = {},
): string {
  const header = `[Script Info]
Title: ${title}
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,44,&H00F2F2F2,&H000000FF,&H00121212,&H90000000,0,0,0,0,100,100,0,0,3,2,0,2,110,110,64,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const palette = ["&H0080D8FF", "&H00FFD080", "&H00A8F0A8", "&H00D4A8FF"];
  const colorBySpeaker = new Map<string, string>();
  let colorIdx = 0;

  const lines = cues.map((cue) => {
    let color = colorBySpeaker.get(cue.speaker);
    if (!color) {
      const role = figures[cue.speaker]?.rolle;
      color = role === "protagonist" ? "&H0066C2FF" : palette[colorIdx++ % palette.length];
      colorBySpeaker.set(cue.speaker, color);
    }
    const safeText = cue.text.replace(/\r?\n/g, "\\N").replace(/\{/g, "(").replace(/\}/g, ")");
    const prefix = `{\\c${color}\\b1}${cue.speaker}:{\\r} `;
    return `Dialogue: 0,${formatAssTime(cue.startMs)},${formatAssTime(cue.endMs)},Default,${cue.speaker},0,0,0,,${prefix}${safeText}`;
  });

  return `${header}${lines.join("\n")}\n`;
}

export async function applyVoiceTempoAndPitch(
  wavBytes: Uint8Array,
  tempo = 1.0,
  pitchSemitones = 0,
): Promise<Uint8Array> {
  const needsTempo = Math.abs(tempo - 1.0) > 0.01;
  const needsPitch = Math.abs(pitchSemitones) > 0.05;
  if (!needsTempo && !needsPitch) return wavBytes;

  const info = extractWavPcmData(wavBytes);
  if (!info) return wavBytes;

  const tmpIn = await Deno.makeTempFile({ prefix: "sb-fx-in-", suffix: ".wav" });
  const tmpOut = await Deno.makeTempFile({ prefix: "sb-fx-out-", suffix: ".wav" });

  try {
    await Deno.writeFile(tmpIn, wavBytes);
    const pitchRatio = Math.pow(2, pitchSemitones / 12);
    const effectiveTempo = Math.max(0.5, Math.min(2.0, tempo / pitchRatio));
    const filters: string[] = [];
    if (needsPitch) {
      filters.push(`asetrate=${Math.round(info.sampleRate * pitchRatio)}`);
      filters.push(`aresample=${info.sampleRate}`);
    }
    filters.push(`atempo=${effectiveTempo.toFixed(3)}`);

    const cmd = new Deno.Command("ffmpeg", {
      args: ["-y", "-i", tmpIn, "-af", filters.join(","), "-ar", String(info.sampleRate), "-ac", "1", tmpOut],
      stdout: "null",
      stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) return wavBytes;
    const processed = await Deno.readFile(tmpOut);
    return processed.length > 44 ? processed : wavBytes;
  } catch {
    return wavBytes;
  } finally {
    await Deno.remove(tmpIn).catch(() => {});
    await Deno.remove(tmpOut).catch(() => {});
  }
}

export async function encodeWavToMp3WithOptionalAtmo(
  wavBytes: Uint8Array,
  atmoAudioPath?: string,
): Promise<{ mp3Bytes: Uint8Array | null }> {
  const tmpWav = await Deno.makeTempFile({ prefix: "sb-mix-", suffix: ".wav" });
  const tmpMp3 = await Deno.makeTempFile({ prefix: "sb-mix-", suffix: ".mp3" });

  let hasAtmo = false;
  if (atmoAudioPath) {
    const stat = await Deno.stat(atmoAudioPath).catch(() => null);
    hasAtmo = Boolean(stat && stat.isFile && stat.size > 0);
  }

  try {
    await Deno.writeFile(tmpWav, wavBytes);
    const args = hasAtmo && atmoAudioPath
      ? [
        "-y",
        "-i",
        tmpWav,
        "-stream_loop",
        "-1",
        "-i",
        atmoAudioPath,
        "-filter_complex",
        "[1:a]volume=0.22[atmo];[0:a][atmo]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[out]",
        "-map",
        "[out]",
        "-c:a",
        "libmp3lame",
        "-q:a",
        "3",
        tmpMp3,
      ]
      : ["-y", "-i", tmpWav, "-c:a", "libmp3lame", "-q:a", "3", tmpMp3];

    const cmd = new Deno.Command("ffmpeg", {
      args,
      stdout: "null",
      stderr: "piped",
    });
    const output = await cmd.output();
    if (!output.success) return { mp3Bytes: null };
    const mp3Bytes = await Deno.readFile(tmpMp3);
    return { mp3Bytes: mp3Bytes.length > 0 ? mp3Bytes : null };
  } catch {
    return { mp3Bytes: null };
  } finally {
    await Deno.remove(tmpWav).catch(() => {});
    await Deno.remove(tmpMp3).catch(() => {});
  }
}

export function resolveAtmoPath(atmoDir: string, fileName?: string): string | undefined {
  const clean = fileName?.trim();
  if (!clean || clean.includes("..") || clean.includes("/")) return undefined;
  return join(atmoDir, clean);
}

export async function resolveExistingAtmoPath(atmoDir: string, fileName?: string): Promise<string | undefined> {
  const direct = resolveAtmoPath(atmoDir, fileName);
  if (direct) {
    const stat = await Deno.stat(direct).catch(() => null);
    if (stat && stat.isFile && stat.size > 0) return direct;
  }
  try {
    const files: string[] = [];
    for await (const entry of Deno.readDir(atmoDir)) {
      if (!entry.isFile || entry.name.includes(".tmp-")) continue;
      if (!/\.(mp3|wav|ogg|m4a|flac)$/i.test(entry.name)) continue;
      files.push(join(atmoDir, entry.name));
    }
    files.sort();
    return files[0];
  } catch {
    return undefined;
  }
}

export async function resolveExistingLoopPaths(loopsDir: string, configuredLoops: string[] = []): Promise<string[]> {
  const candidates: string[] = [];
  for (const raw of configuredLoops) {
    const clean = raw.trim();
    if (!clean || clean.includes("..") || clean.includes("/")) continue;
    const full = join(loopsDir, clean);
    const stat = await Deno.stat(full).catch(() => null);
    if (stat && stat.isFile && stat.size > 0) candidates.push(full);
  }
  if (candidates.length > 0) return candidates;

  try {
    for await (const entry of Deno.readDir(loopsDir)) {
      if (!entry.isFile || entry.name.includes(".tmp-")) continue;
      if (!/\.(mp4|mov|webm)$/i.test(entry.name)) continue;
      candidates.push(join(loopsDir, entry.name));
    }
  } catch {
    return [];
  }
  return candidates.sort();
}

function escapeAssFilterPath(path: string): string {
  return path.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

export interface Mp4ProgressInfo {
  percent: number;
  outTimeSec: number;
  totalSec: number;
  speed: string;
  etaSec?: number;
}

function parseFfmpegSpeed(speedRaw: string): number {
  const match = speedRaw.match(/([\d.]+)x/);
  return match ? Number(match[1]) : 0;
}

async function probeVideoDurationSec(videoPath: string): Promise<number> {
  try {
    const out = await new Deno.Command("ffprobe", {
      args: ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", videoPath],
      stdout: "piped",
      stderr: "null",
    }).output();
    if (!out.success) return 10;
    const sec = Number(new TextDecoder().decode(out.stdout).trim());
    return Number.isFinite(sec) && sec > 0.2 ? sec : 10;
  } catch {
    return 10;
  }
}

export async function renderMp4Video(options: {
  audioBytes: Uint8Array;
  audioExt: "mp3" | "wav";
  assText: string;
  durationSec: number;
  loopPaths: string[];
  onProgress?: (info: Mp4ProgressInfo) => void;
}): Promise<Uint8Array> {
  const tmpAudio = await Deno.makeTempFile({ prefix: "sb-vid-a-", suffix: `.${options.audioExt}` });
  const tmpAss = await Deno.makeTempFile({ prefix: "sb-vid-sub-", suffix: ".ass" });
  const tmpOut = await Deno.makeTempFile({ prefix: "sb-vid-out-", suffix: ".mp4" });
  const targetSec = Math.max(2, Math.ceil(options.durationSec));

  try {
    await Deno.writeFile(tmpAudio, options.audioBytes);
    await Deno.writeTextFile(tmpAss, options.assText);
    const assEscaped = escapeAssFilterPath(tmpAss);

    const args: string[] = ["-y"];
    let filterComplex = "";
    let videoMap = "[vout]";
    let audioInputIdx = 1;

    if (options.loopPaths.length === 0) {
      // Fallback: atmospheric dark noir background with subtle vignette + burned-in ASS subtitles
      args.push("-f", "lavfi", "-i", `color=c=#0b0f17:s=1920x1080:r=24:d=${targetSec}`);
      args.push("-i", tmpAudio);
      audioInputIdx = 1;
      filterComplex = `[0:v]vignette=angle=PI/4,setpts=PTS-STARTPTS,ass='${assEscaped}'[vout]`;
    } else if (options.loopPaths.length === 1) {
      args.push("-stream_loop", "-1", "-i", options.loopPaths[0]);
      args.push("-i", tmpAudio);
      audioInputIdx = 1;
      filterComplex =
        `[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,setsar=1,setpts=PTS-STARTPTS,ass='${assEscaped}'[vout]`;
    } else {
      // Rotate naturally through each clip's full duration (Clip1 -> Clip2 -> ... -> Clip1 -> ...)
      const durations = await Promise.all(options.loopPaths.map((lp) => probeVideoDurationSec(lp)));
      const playlist: string[] = [];
      let accumSec = 0;
      let cursor = 0;
      while (accumSec < targetSec + 2 && playlist.length < 120) {
        const idx = cursor % options.loopPaths.length;
        playlist.push(options.loopPaths[idx]);
        accumSec += durations[idx];
        cursor++;
      }

      for (const lp of playlist) {
        args.push("-i", lp);
      }
      args.push("-i", tmpAudio);
      audioInputIdx = playlist.length;

      const normParts = playlist.map((_, idx) =>
        `[${idx}:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,setsar=1,setpts=PTS-STARTPTS[v${idx}]`
      );
      const concatInputs = playlist.map((_, idx) => `[v${idx}]`).join("");
      filterComplex = `${normParts.join(";")};${concatInputs}concat=n=${playlist.length}:v=1:a=0,setpts=PTS-STARTPTS,ass='${assEscaped}'[vout]`;
    }
    args.push(
      "-filter_complex",
      filterComplex,
      "-map",
      videoMap,
      "-map",
      `${audioInputIdx}:a`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "22",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      "-movflags",
      "+faststart",
      "-progress",
      "pipe:1",
      "-nostats",
      tmpOut,
    );
    videoMap = "[vout]";

    const child = new Deno.Command("ffmpeg", {
      args,
      stdout: "piped",
      stderr: "piped",
    }).spawn();

    const stderrPromise = new Response(child.stderr).text();
    const reader = child.stdout.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let currentOutTimeSec = 0;
    let currentSpeed = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        const eqIdx = line.indexOf("=");
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx);
        const val = line.slice(eqIdx + 1);
        if (key === "out_time_us") {
          const us = Number(val);
          if (Number.isFinite(us) && us >= 0) currentOutTimeSec = us / 1_000_000;
        } else if (key === "speed") {
          currentSpeed = val;
        } else if (key === "progress") {
          const percent = Math.min(99, Math.max(0, Math.round((currentOutTimeSec / targetSec) * 100)));
          const speedNum = parseFfmpegSpeed(currentSpeed);
          const etaSec = speedNum > 0 ? Math.max(0, Math.round((targetSec - currentOutTimeSec) / speedNum)) : undefined;
          options.onProgress?.({
            percent: val === "end" ? 99 : percent,
            outTimeSec: Math.round(currentOutTimeSec * 10) / 10,
            totalSec: targetSec,
            speed: currentSpeed || "—",
            etaSec,
          });
        }
      }
    }

    const [status, stderrText] = await Promise.all([child.status, stderrPromise]);
    if (!status.success) {
      const errText = stderrText.slice(-400);
      throw new Error(`ffmpeg MP4-Fehler: ${errText || "unbekannt"}`);
    }
    const mp4Bytes = await Deno.readFile(tmpOut);
    if (mp4Bytes.length === 0) throw new Error("Leere MP4-Datei erzeugt.");
    return mp4Bytes;
  } finally {
    await Deno.remove(tmpAudio).catch(() => {});
    await Deno.remove(tmpAss).catch(() => {});
    await Deno.remove(tmpOut).catch(() => {});
  }
}

function wrapHeadlineTwoLines(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1 || text.trim().length <= 14) return text.trim().toUpperCase();
  const mid = Math.ceil(words.length / 2);
  return `${words.slice(0, mid).join(" ").toUpperCase()}\\N${words.slice(mid).join(" ").toUpperCase()}`;
}

export function deriveThumbnailLabels(options: {
  titel: string;
  serie?: string;
  kicker?: string;
  headline?: string;
  subline?: string;
}): { kicker: string; headline: string; subline: string } {
  const rawTitle = options.titel.trim() || "Neue Episode";
  const splitMatch = rawTitle.match(/^(.+?)\s*[–—-]\s*(.+)$/);
  const autoKicker = splitMatch
    ? splitMatch[1].trim().replace(/\s*#(\d+)/, "  ·  FALL #$1").toUpperCase()
    : (options.serie?.trim() || "SCHATTENBILD").toUpperCase();
  const autoHeadline = splitMatch ? splitMatch[2].trim() : rawTitle;

  const kicker = (options.kicker?.trim() || autoKicker).toUpperCase();
  const headline = wrapHeadlineTwoLines(options.headline?.trim() || autoHeadline);
  const subline = (options.subline?.trim() || "CYBERPUNK-NOIR HÖRSPIEL").toUpperCase();
  return { kicker, headline, subline };
}

export function buildThumbnailAss(options: {
  titel: string;
  serie?: string;
  kicker?: string;
  headline?: string;
  subline?: string;
}): string {
  const { kicker, headline, subline } = deriveThumbnailLabels(options);
  const esc = (s: string) => s.replace(/\{/g, "(").replace(/\}/g, ")");
  const lines = [
    "[Script Info]",
    `Title: ${esc(options.titel || "Thumbnail")}`,
    "ScriptType: v4.00+",
    "PlayResX: 1280",
    "PlayResY: 720",
    "WrapStyle: 0",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Kicker,DejaVu Sans,28,&H0066C2FF,&H000000FF,&H000A0D12,&HC0000000,-1,0,0,0,100,100,5,0,1,2,3,7,72,72,210,1",
    "Style: Headline,DejaVu Sans,80,&H00F4F6F8,&H000000FF,&H000A0D12,&HB0000000,-1,0,0,0,100,100,1,0,1,3,5,7,72,72,258,1",
    "Style: Subline,DejaVu Sans,24,&H00E8C89E,&H000000FF,&H000A0D12,&HB0000000,-1,0,0,0,100,100,4,0,1,2,3,7,72,72,465,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    `Dialogue: 0,0:00:00.00,0:00:05.00,Kicker,,0,0,0,,${esc(kicker)}`,
    `Dialogue: 0,0:00:00.00,0:00:05.00,Headline,,0,0,0,,${esc(headline)}`,
    `Dialogue: 0,0:00:00.00,0:00:05.00,Subline,,0,0,0,,${esc(subline)}`,
    "",
  ];
  return lines.join("\n");
}

export async function renderThumbnailJpg(options: {
  imageBytes: Uint8Array;
  imageExt: string;
  titel: string;
  serie?: string;
  kicker?: string;
  headline?: string;
  subline?: string;
}): Promise<Uint8Array> {
  const safeExt = options.imageExt.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
  const tmpIn = await Deno.makeTempFile({ prefix: "sb-thumb-in-", suffix: `.${safeExt}` });
  const tmpAss = await Deno.makeTempFile({ prefix: "sb-thumb-sub-", suffix: ".ass" });
  const tmpOut = await Deno.makeTempFile({ prefix: "sb-thumb-out-", suffix: ".jpg" });

  try {
    await Deno.writeFile(tmpIn, options.imageBytes);
    await Deno.writeTextFile(tmpAss, buildThumbnailAss(options));
    const assEscaped = escapeAssFilterPath(tmpAss);
    const vf = `scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1,vignette=angle=PI/5,ass='${assEscaped}'`;

    const cmd = new Deno.Command("ffmpeg", {
      args: ["-y", "-i", tmpIn, "-vf", vf, "-q:v", "2", tmpOut],
      stdout: "null",
      stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) {
      const errText = new TextDecoder().decode(out.stderr).slice(-400);
      throw new Error(`ffmpeg Thumbnail-Fehler: ${errText || "unbekannt"}`);
    }
    const jpgBytes = await Deno.readFile(tmpOut);
    if (jpgBytes.length === 0) throw new Error("Leeres Thumbnail erzeugt.");
    return jpgBytes;
  } finally {
    await Deno.remove(tmpIn).catch(() => {});
    await Deno.remove(tmpAss).catch(() => {});
    await Deno.remove(tmpOut).catch(() => {});
  }
}
