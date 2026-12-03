/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { applyPronunciationLexicon, type PronunciationEntry, validateIpaAgainstPhonemeMap } from "./pronunciation.ts";
import { runInTtsQueue, splitTtsTextChunks, stripDirectorInstructionsAndMarkdown } from "./tts.ts";

Deno.test("tts - strips director instructions and markdown while preserving inline IPA", () => {
  const input = "**Hallo** {{sl: geheimer Hinweis}} [Zeitsprung zum Morgen] Der [[ ˈskalt ]] spricht *leise* {{gm: noch mehr}}.";
  const cleaned = stripDirectorInstructionsAndMarkdown(input);
  assertEquals(cleaned, "Hallo Der [[ ˈskalt ]] spricht leise .");
});

Deno.test("tts - chunks text into ~200-word blocks aligned to sentence boundaries", () => {
  const sentence = "Dies ist ein Test-Satz mit genau zehn Wörtern im Text.";
  const repeated = Array.from({ length: 45 }, () => sentence).join(" "); // 450 words
  const chunks = splitTtsTextChunks(repeated, 200);
  assertEquals(chunks.length, 3);
  for (const chunk of chunks) {
    const words = chunk.trim().split(/\s+/).length;
    assertEquals(words <= 200, true);
    assertEquals(chunk.endsWith("."), true);
  }
});

Deno.test("pronunciation - single-pass in-place replace handles hyphens, phrases, engines, and protected blocks", () => {
  const entries: PronunciationEntry[] = [
    {
      id: "1",
      term: "Skald",
      language: "de",
      ipa: "ˈskalt",
      respelling: "Skalt",
      caseSensitive: false,
      scope: "global",
    },
    {
      id: "2",
      term: "Jean-Luc",
      language: "fr",
      ipa: "ʒɑ̃ˈlyk",
      respelling: "Schang-Lük",
      caseSensitive: true,
      scope: "global",
    },
    {
      id: "3",
      term: "New York",
      language: "en",
      ipa: "njuː ˈjɔːk",
      respelling: "Nju Jork",
      caseSensitive: false,
      scope: "global",
    },
    {
      id: "4",
      term: "ˈskalt",
      language: "de",
      ipa: "FOOBAR",
      respelling: "FOOBAR",
      caseSensitive: false,
      scope: "global",
    },
  ];

  const source = "Skald und Jean-Luc reisen nach New York. [Skald flüstert] {{sl: Jean-Luc}} [[ ˈskalt ]]";

  const piperOut = applyPronunciationLexicon(source, entries, "piper");
  assertEquals(
    piperOut,
    "[[ ˈskalt ]] und [[ ʒɑ̃ˈlyk ]] reisen nach [[ njuː ˈjɔːk ]]. [Skald flüstert] {{sl: Jean-Luc}} [[ ˈskalt ]]",
  );

  const supertonicOut = applyPronunciationLexicon(source, entries, "supertonic");
  assertEquals(
    supertonicOut,
    "Skalt und Schang-Lük reisen nach Nju Jork. [Skald flüstert] {{sl: Jean-Luc}} [[ ˈskalt ]]",
  );
});

Deno.test("pronunciation - validates IPA phonemes against phoneme_id_map", () => {
  const inventory = new Set(["ˈ", "s", "k", "a", "l", "t", "aɪ", "n"]);
  const ok = validateIpaAgainstPhonemeMap("ˈskalt", inventory);
  assertEquals(ok.valid, true);
  assertEquals(ok.unknownPhonemes, []);

  const bad = validateIpaAgainstPhonemeMap("ˈskɑθ", inventory);
  assertEquals(bad.valid, false);
  assertEquals(bad.unknownPhonemes, ["ɑ", "θ"]);
});

Deno.test("tts - runInTtsQueue executes tasks strictly sequentially without overlap", async () => {
  const events: string[] = [];
  let active = 0;
  let maxActive = 0;

  const makeTask = (label: string, delayMs: number) =>
    runInTtsQueue(async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      events.push(`start:${label}`);
      await new Promise((r) => setTimeout(r, delayMs));
      events.push(`end:${label}`);
      active -= 1;
      return label;
    });

  const results = await Promise.all([
    makeTask("piper", 25),
    makeTask("supertonic", 10),
    makeTask("piper2", 5),
  ]);

  assertEquals(results, ["piper", "supertonic", "piper2"]);
  assertEquals(maxActive, 1);
  assertEquals(events, [
    "start:piper",
    "end:piper",
    "start:supertonic",
    "end:supertonic",
    "start:piper2",
    "end:piper2",
  ]);
});

Deno.test("tts - priority queue preempts low-priority jobs and respects AbortSignal", async () => {
  const order: string[] = [];
  const ac = new AbortController();

  const t1 = runInTtsQueue(async () => {
    await new Promise((r) => setTimeout(r, 20));
    order.push("low-running");
  }, "low");

  const t2 = runInTtsQueue(() => {
    order.push("low-queued");
    return Promise.resolve();
  }, "low");

  const tAborted = runInTtsQueue(
    () => {
      order.push("should-not-run");
      return Promise.resolve();
    },
    "low",
    ac.signal,
  ).catch((err) => err?.name);
  ac.abort();

  const tHigh = runInTtsQueue(() => {
    order.push("high-interactive");
    return Promise.resolve();
  }, "high");

  const [_, __, abortedName, ___] = await Promise.all([t1, t2, tAborted, tHigh]);
  assertEquals(abortedName, "AbortError");
  assertEquals(order, ["low-running", "high-interactive", "low-queued"]);
});
