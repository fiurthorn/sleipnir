/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { buildAssContent, buildSrtContent, buildStitchedWav, buildThumbnailAss, deriveThumbnailLabels, extractWavPcmData } from "./renderer.ts";

function buildSilentWav(durationMs: number): Uint8Array {
  const sampleRate = 44100;
  const pcmLen = Math.round((sampleRate * durationMs) / 1000) * 2;
  return buildStitchedWav([{ pcm: new Uint8Array(pcmLen), pauseAfterMs: 0 }], sampleRate, 1, 16);
}

Deno.test("renderer - extracts WAV duration and builds exact SRT & ASS subtitles", () => {
  const wav1 = buildSilentWav(1500);
  const info = extractWavPcmData(wav1);
  assertEquals(info?.durationMs, 1500);

  const cues = [
    { index: 0, startMs: 0, endMs: 1500, speaker: "Voss", text: "Der Regen fiel.", sceneTag: "Sektor 4" },
    { index: 1, startMs: 2150, endMs: 4200, speaker: "Lumen", text: "Kein Bremsweg.", sceneTag: "Sektor 4" },
  ];

  const srt = buildSrtContent(cues);
  assertEquals(srt.includes("00:00:00,000 --> 00:00:01,500\nVoss: Der Regen fiel."), true);
  assertEquals(srt.includes("00:00:02,150 --> 00:00:04,200\nLumen: Kein Bremsweg."), true);

  const ass = buildAssContent(cues, "Testfolge", {
    Voss: { rolle: "protagonist", stimme: "M2", pitch: 0, tempo: 1, ton: "" },
  });
  assertEquals(ass.includes("Dialogue: 0,0:00:00.00,0:00:01.50,Default,Voss"), true);
});

Deno.test("renderer - derives thumbnail labels and builds 1280x720 ASS overlay", () => {
  const labels = deriveThumbnailLabels({
    titel: "Akte Voss #01 – Das stumme Relais",
    serie: "Akte Voss",
  });
  assertEquals(labels.kicker, "AKTE VOSS  ·  FALL #01");
  assertEquals(labels.headline, "DAS STUMME\\NRELAIS");
  assertEquals(labels.subline, "CYBERPUNK-NOIR HÖRSPIEL");

  const ass = buildThumbnailAss({ titel: "Akte Voss #01 – Das stumme Relais", serie: "Akte Voss" });
  assertEquals(ass.includes("PlayResX: 1280"), true);
  assertEquals(ass.includes("DAS STUMME\\NRELAIS"), true);
});
