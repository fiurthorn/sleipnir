/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

export type TtsEngineId = "supertonic";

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
  enabled?: boolean;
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

export type TtsQueuePriority = "high" | "low";

/**
 * Global sequential priority queue for local TTS synthesis so requests never
 * run concurrently under full CPU load, while interactive playback ("high")
 * always preempts background export ("low").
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

const supertonicProvider = new SupertonicProvider();

export function getTtsProvider(_engine?: TtsEngineId): TtsProvider {
  return supertonicProvider;
}

export async function getAllTtsStatuses(
  forceProbe = false,
): Promise<Record<TtsEngineId, TtsProviderStatus>> {
  const [stHealth, stVoices] = await Promise.all([
    supertonicProvider.checkHealth(forceProbe),
    supertonicProvider.listVoices(),
  ]);

  return {
    supertonic: {
      id: "supertonic",
      label: supertonicProvider.label,
      url: stHealth.url,
      available: stHealth.available,
      voices: stVoices,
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
