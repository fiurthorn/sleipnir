/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

export type TtsEngineId = "supertonic" | "piper";

export interface TtsVoiceInfo {
  id: string;
  name: string;
  gender: "female" | "male" | "neutral";
  language?: string;
}

export interface TtsSynthesisRequest {
  text: string;
  voice: string;
  speed: number;
  priority?: TtsQueuePriority;
  signal?: AbortSignal;
}

export interface TtsSynthesisResult {
  bytes: Uint8Array;
  contentType: string;
}

export interface TtsProviderStatus {
  id: TtsEngineId;
  label: string;
  url: string;
  available: boolean;
  voices: TtsVoiceInfo[];
}

export interface TtsProvider {
  readonly id: TtsEngineId;
  readonly label: string;
  checkHealth(
    forceProbe?: boolean,
  ): Promise<{ url: string; available: boolean }>;
  listVoices(forceProbe?: boolean): Promise<TtsVoiceInfo[]>;
  synthesize(req: TtsSynthesisRequest): Promise<TtsSynthesisResult>;
}

export const DEFAULT_SUPERTONIC_VOICES: TtsVoiceInfo[] = [
  { id: "F1", name: "F1 (Weiblich 1)", gender: "female", language: "de" },
  { id: "F2", name: "F2 (Weiblich 2)", gender: "female", language: "de" },
  { id: "F3", name: "F3 (Weiblich 3)", gender: "female", language: "de" },
  { id: "F4", name: "F4 (Weiblich 4)", gender: "female", language: "de" },
  { id: "F5", name: "F5 (Weiblich 5)", gender: "female", language: "de" },
  { id: "M1", name: "M1 (Männlich 1)", gender: "male", language: "de" },
  { id: "M2", name: "M2 (Männlich 2)", gender: "male", language: "de" },
  { id: "M3", name: "M3 (Männlich 3)", gender: "male", language: "de" },
  { id: "M4", name: "M4 (Männlich 4)", gender: "male", language: "de" },
  { id: "M5", name: "M5 (Männlich 5)", gender: "male", language: "de" },
];

export const DEFAULT_PIPER_VOICES: TtsVoiceInfo[] = [
  {
    id: "de_DE-thorsten-medium",
    name: "Thorsten (Deutsch, Medium)",
    gender: "male",
    language: "de_DE",
  },
];

export type TtsQueuePriority = "high" | "low";

/**
 * Global sequential priority queue shared across all local TTS engines
 * so Piper and Supertonic never synthesize concurrently under full CPU load,
 * while interactive playback ("high") always preempts background prefetch/export ("low").
 */
interface QueuedTtsJob<T> {
  priority: TtsQueuePriority;
  signal?: AbortSignal;
  task: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

const highPriorityQueue: QueuedTtsJob<unknown>[] = [];
const lowPriorityQueue: QueuedTtsJob<unknown>[] = [];
let ttsQueueRunning = false;

async function drainTtsQueue(): Promise<void> {
  if (ttsQueueRunning) return;
  ttsQueueRunning = true;
  try {
    while (highPriorityQueue.length > 0 || lowPriorityQueue.length > 0) {
      const next = highPriorityQueue.shift() ?? lowPriorityQueue.shift();
      if (!next) continue;
      if (next.signal?.aborted) {
        next.reject(new DOMException("Aborted", "AbortError"));
        continue;
      }
      try {
        const result = await next.task();
        next.resolve(result);
      } catch (err) {
        next.reject(err);
      }
    }
  } finally {
    ttsQueueRunning = false;
  }
}

export function runInTtsQueue<T>(
  task: () => Promise<T>,
  priority: TtsQueuePriority = "high",
  signal: AbortSignal | undefined = undefined,
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise<T>((resolve, reject) => {
    const job: QueuedTtsJob<unknown> = {
      priority,
      signal,
      task,
      resolve: resolve as (value: unknown) => void,
      reject,
    };
    if (priority === "high") highPriorityQueue.push(job);
    else lowPriorityQueue.push(job);
    void drainTtsQueue();
  });
}

async function probeCandidateUrls(
  explicitEnvKey: string,
  candidates: string[],
  healthPath: string,
  cachedUrl: string,
  forceProbe: boolean,
): Promise<{ url: string; available: boolean }> {
  const explicit = Deno.env.get(explicitEnvKey)?.trim();
  if (explicit) {
    const clean = explicit.replace(/\/+$/, "");
    if (!forceProbe) return { url: clean, available: true };
    try {
      const res = await fetch(`${clean}${healthPath}`, {
        signal: AbortSignal.timeout(1500),
      });
      return { url: clean, available: res.ok };
    } catch {
      return { url: clean, available: false };
    }
  }

  const unique = [cachedUrl, ...candidates].filter(
    (v, i, arr) => Boolean(v) && arr.indexOf(v) === i,
  );
  for (const url of unique) {
    try {
      const res = await fetch(`${url}${healthPath}`, {
        signal: AbortSignal.timeout(1200),
      });
      if (res.ok) return { url, available: true };
    } catch {
      // try next candidate
    }
  }

  return { url: cachedUrl || candidates[0], available: false };
}

class SupertonicProvider implements TtsProvider {
  readonly id: TtsEngineId = "supertonic";
  readonly label = "Supertonic (Lokal)";
  private cachedUrl = "";

  async checkHealth(
    forceProbe = false,
  ): Promise<{ url: string; available: boolean }> {
    const res = await probeCandidateUrls(
      "SUPERTONIC_URL",
      [
        "http://127.0.0.1:8088",
        "http://host.containers.internal:8088",
        "http://host.docker.internal:8088",
        "http://supertonic:8088",
      ],
      "/health",
      this.cachedUrl,
      forceProbe,
    );
    if (res.available) this.cachedUrl = res.url;
    return res;
  }

  listVoices(): Promise<TtsVoiceInfo[]> {
    return Promise.resolve(DEFAULT_SUPERTONIC_VOICES);
  }

  async synthesize(req: TtsSynthesisRequest): Promise<TtsSynthesisResult> {
    const { url: baseUrl, available } = await this.checkHealth(false);
    if (!available && !Deno.env.get("SUPERTONIC_URL")?.trim()) {
      throw new Error("Supertonic ist lokal nicht erreichbar (Port 8088).");
    }

    return await runInTtsQueue(
      async () => {
        const timeoutSignal = AbortSignal.timeout(30000);
        const signal = req.signal ? AbortSignal.any([timeoutSignal, req.signal]) : timeoutSignal;
        let res = await fetch(`${baseUrl}/synthesize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: req.text,
            lang: "de",
            voice: req.voice || "F1",
            normalize: true,
          }),
          signal,
        });

        if (res.status === 404) {
          res = await fetch(`${baseUrl}/v1/audio/speech`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "supertonic",
              input: req.text,
              voice: req.voice || "F1",
              response_format: "wav",
              speed: req.speed,
            }),
            signal,
          });
        }

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          throw new Error(
            `Supertonic-Fehler (${res.status}): ${errText.slice(0, 200)}`,
          );
        }

        const resType = (res.headers.get("Content-Type") || "").toLowerCase();
        if (resType.includes("application/json")) {
          const meta = (await res.json().catch(() => null)) as {
            output_file?: string;
          } | null;
          const rawFile = meta?.output_file ? String(meta.output_file).replace(/^\/+/, "") : "";
          if (!rawFile || rawFile.includes("..") || rawFile.includes("/")) {
            throw new Error(
              "Supertonic lieferte keine gültige Audio-Datei zurück.",
            );
          }
          const audioRes = await fetch(
            `${baseUrl}/${encodeURIComponent(rawFile)}`,
            {
              signal: AbortSignal.timeout(15000),
            },
          );
          if (!audioRes.ok) {
            throw new Error(
              `Audio-Download fehlgeschlagen (${audioRes.status})`,
            );
          }
          return {
            bytes: new Uint8Array(await audioRes.arrayBuffer()),
            contentType: audioRes.headers.get("Content-Type") || "audio/wav",
          };
        }

        return {
          bytes: new Uint8Array(await res.arrayBuffer()),
          contentType: res.headers.get("Content-Type") || "audio/wav",
        };
      },
      req.priority ?? "high",
      req.signal,
    );
  }
}

interface PiperVoiceMetadata {
  language?: { code?: string; name_native?: string };
  audio?: { quality?: string; sample_rate?: number };
  num_speakers?: number;
  speaker_id_map?: Record<string, number>;
  phoneme_id_map?: Record<string, number[]>;
}

function inferPiperGender(voiceId: string): "female" | "male" | "neutral" {
  const lower = voiceId.toLowerCase();
  if (
    /(kerstin|ramona|eva|lila|dii|lessac|amy|jenny|cori|alba|fem)/.test(lower)
  ) {
    return "female";
  }
  if (
    /(thorsten|karlsson|pavoque|jarvis|kantodel|ryan|alan|joe|male)/.test(lower)
  ) {
    return "male";
  }
  return "neutral";
}

function formatPiperVoiceName(
  voiceId: string,
  meta?: PiperVoiceMetadata,
): string {
  const parts = voiceId.split("-");
  const speakerRaw = parts[1] || voiceId;
  const speaker = speakerRaw.charAt(0).toUpperCase() + speakerRaw.slice(1);
  const quality = meta?.audio?.quality || parts[2] || "";
  const lang = meta?.language?.code || parts[0] || "";
  const details = [lang, quality].filter(Boolean).join(", ");
  return details ? `${speaker} (${details})` : speaker;
}

class PiperProvider implements TtsProvider {
  readonly id: TtsEngineId = "piper";
  readonly label = "Piper (Lokal, IPA)";
  private cachedUrl = "";
  private phonemeMapCache = new Map<string, Set<string>>();

  async checkHealth(
    forceProbe = false,
  ): Promise<{ url: string; available: boolean }> {
    const res = await probeCandidateUrls(
      "PIPER_URL",
      [
        "http://127.0.0.1:5000",
        "http://host.containers.internal:5000",
        "http://host.docker.internal:5000",
        "http://piper:5000",
      ],
      "/info",
      this.cachedUrl,
      forceProbe,
    );
    if (res.available) this.cachedUrl = res.url;
    return res;
  }

  private async fetchVoicesMetadata(
    baseUrl: string,
  ): Promise<Record<string, PiperVoiceMetadata>> {
    const res = await fetch(`${baseUrl}/voices`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return {};
    const parsed = (await res.json().catch(() => ({}))) as Record<
      string,
      PiperVoiceMetadata
    >;
    for (const [voiceId, meta] of Object.entries(parsed)) {
      if (meta?.phoneme_id_map && typeof meta.phoneme_id_map === "object") {
        this.phonemeMapCache.set(
          voiceId,
          new Set(Object.keys(meta.phoneme_id_map)),
        );
      }
    }
    return parsed;
  }

  async listVoices(forceProbe = false): Promise<TtsVoiceInfo[]> {
    const { url: baseUrl, available } = await this.checkHealth(forceProbe);
    if (!available) return DEFAULT_PIPER_VOICES;

    try {
      const metaMap = await this.fetchVoicesMetadata(baseUrl);
      const entries = Object.entries(metaMap);
      if (entries.length === 0) return DEFAULT_PIPER_VOICES;

      const voices: TtsVoiceInfo[] = [];
      for (const [id, meta] of entries) {
        const speakerEntries = meta?.speaker_id_map ? Object.entries(meta.speaker_id_map) : [];
        if ((meta?.num_speakers ?? 1) > 1 && speakerEntries.length > 0) {
          const baseName = formatPiperVoiceName(id, meta);
          const limited = speakerEntries.slice(0, 12);
          for (const [speakerLabel, speakerId] of limited) {
            voices.push({
              id: `${id}#${speakerId}`,
              name: `${baseName} – ${speakerLabel}`,
              gender: inferPiperGender(id),
              language: meta?.language?.code,
            });
          }
          continue;
        }
        voices.push({
          id,
          name: formatPiperVoiceName(id, meta),
          gender: inferPiperGender(id),
          language: meta?.language?.code,
        });
      }
      return voices;
    } catch {
      return DEFAULT_PIPER_VOICES;
    }
  }

  async getPhonemeInventory(voiceId?: string): Promise<Set<string> | null> {
    const rawTarget = voiceId?.trim() || "de_DE-thorsten-medium";
    const target = rawTarget.split("#")[0];
    const cached = this.phonemeMapCache.get(target);
    if (cached) return cached;

    const { url: baseUrl, available } = await this.checkHealth(false);
    if (!available) return null;
    await this.fetchVoicesMetadata(baseUrl).catch(() => ({}));
    return (
      this.phonemeMapCache.get(target) ??
        this.phonemeMapCache.values().next().value ??
        null
    );
  }

  async synthesize(req: TtsSynthesisRequest): Promise<TtsSynthesisResult> {
    const { url: baseUrl, available } = await this.checkHealth(false);
    if (!available && !Deno.env.get("PIPER_URL")?.trim()) {
      throw new Error("Piper TTS ist lokal nicht erreichbar (Port 5000).");
    }

    const safeSpeed = Number.isFinite(req.speed) && req.speed > 0 ? req.speed : 1.0;
    const lengthScale = Math.min(
      2.0,
      Math.max(0.5, Number((1.0 / safeSpeed).toFixed(3))),
    );
    const payload: Record<string, unknown> = {
      text: req.text,
      length_scale: lengthScale,
    };
    if (req.voice?.trim()) {
      const [modelId, rawSpeakerId] = req.voice.trim().split("#");
      payload.voice = modelId;
      if (rawSpeakerId !== undefined && /^\d+$/.test(rawSpeakerId)) {
        payload.speaker_id = Number(rawSpeakerId);
      }
    }

    return await runInTtsQueue(
      async () => {
        const timeoutSignal = AbortSignal.timeout(30000);
        const signal = req.signal ? AbortSignal.any([timeoutSignal, req.signal]) : timeoutSignal;
        const res = await fetch(`${baseUrl}/synthesize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal,
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          throw new Error(
            `Piper-Fehler (${res.status}): ${errText.slice(0, 200)}`,
          );
        }

        const bytes = new Uint8Array(await res.arrayBuffer());
        return {
          bytes,
          contentType: "audio/wav",
        };
      },
      req.priority ?? "high",
      req.signal,
    );
  }
}

const supertonicProvider = new SupertonicProvider();
const piperProvider = new PiperProvider();

export function getTtsProvider(engine: TtsEngineId): TtsProvider {
  return engine === "piper" ? piperProvider : supertonicProvider;
}

export function getPiperProvider(): PiperProvider {
  return piperProvider;
}

export async function getAllTtsStatuses(
  forceProbe = false,
): Promise<Record<TtsEngineId, TtsProviderStatus>> {
  const [stHealth, stVoices, piHealth, piVoices] = await Promise.all([
    supertonicProvider.checkHealth(forceProbe),
    supertonicProvider.listVoices(),
    piperProvider.checkHealth(forceProbe),
    piperProvider.listVoices(forceProbe),
  ]);

  return {
    supertonic: {
      id: "supertonic",
      label: supertonicProvider.label,
      url: stHealth.url,
      available: stHealth.available,
      voices: stVoices,
    },
    piper: {
      id: "piper",
      label: piperProvider.label,
      url: piHealth.url,
      available: piHealth.available,
      voices: piVoices,
    },
  };
}

const HAS_WORD_CHAR_RE = /[\p{L}\p{N}]/u;

/**
 * Strips hidden SL/GM blocks ({{sl: ...}}, {{gm: ...}}), single-bracket director
 * instructions ([Regieanweisung]), and markdown emphasis while preserving [[ IPA ]] blocks.
 */
export function stripDirectorInstructionsAndMarkdown(text: string): string {
  return text
    .replace(/\{\{\s*(?:sl|gm)\s*:[\s\S]*?\}\}/gi, " ")
    .replace(/(?<!\[)\[[^\[\]\n]+\](?!\])/g, " ")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter((w) => HAS_WORD_CHAR_RE.test(w)).length;
}

function splitLongSentenceByWords(
  sentence: string,
  maxWords: number,
): string[] {
  const words = sentence.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return [sentence.trim()];
  const out: string[] = [];
  for (let i = 0; i < words.length; i += maxWords) {
    out.push(words.slice(i, i + maxWords).join(" "));
  }
  return out;
}

/**
 * Splits cleaned text into chunks of up to `maxWords` words (~200 by default),
 * aligned to sentence boundaries (. ! ?) so phrases are not cut mid-sentence.
 */
export function splitTtsTextChunks(text: string, maxWords = 200): string[] {
  const clean = stripDirectorInstructionsAndMarkdown(text);
  if (!clean || !HAS_WORD_CHAR_RE.test(clean)) return [];
  if (countWords(clean) <= maxWords) return [clean];

  const rawSentences = clean.match(/[^.!?]+[.!?]+["'»”)]*|[^.!?]+$/g) || [
    clean,
  ];
  const sentences: string[] = [];
  for (const raw of rawSentences) {
    const trimmed = raw.trim();
    if (!trimmed || !HAS_WORD_CHAR_RE.test(trimmed)) continue;
    if (countWords(trimmed) > maxWords) {
      sentences.push(...splitLongSentenceByWords(trimmed, maxWords));
    } else {
      sentences.push(trimmed);
    }
  }

  const chunks: string[] = [];
  let current = "";
  let currentWords = 0;

  for (const sentence of sentences) {
    const sWords = countWords(sentence);
    if (current && currentWords + sWords > maxWords) {
      chunks.push(current);
      current = sentence;
      currentWords = sWords;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
      currentWords += sWords;
    }
  }

  if (current && HAS_WORD_CHAR_RE.test(current)) {
    chunks.push(current);
  }
  return chunks;
}
