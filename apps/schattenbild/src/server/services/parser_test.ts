/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { applyPronunciationLexicon, parseEpisodeMarkdown, parseScriptSegments, stringifyEpisodeMarkdown } from "./parser.ts";
import type { LexiconEntry } from "./types.ts";

Deno.test("parseEpisodeMarkdown & stringifyEpisodeMarkdown roundtrip", () => {
  const sample = `---
titel: "Akte Voss #01"
serie: "Akte Voss"
status: "entwurf"
ziel_dauer_min: 12
figuren:
  Voss:
    rolle: "protagonist"
    stimme: "M2"
---

[Voss]
Der Regen fiel leise.
`;
  const parsed = parseEpisodeMarkdown(sample);
  assertEquals(parsed.hasFrontmatter, true);
  assertEquals(parsed.meta.titel, "Akte Voss #01");
  assertEquals(parsed.meta.figuren.Voss.stimme, "M2");

  const reserialized = stringifyEpisodeMarkdown(parsed.meta, parsed.body);
  const parsedAgain = parseEpisodeMarkdown(reserialized);
  assertEquals(parsedAgain.meta.titel, "Akte Voss #01");
  assertEquals(parsedAgain.body.trim(), "[Voss]\nDer Regen fiel leise.");
});

Deno.test("applyPronunciationLexicon & parseScriptSegments - splits pauses and keeps subtitle clean", () => {
  const lexicon: LexiconEntry[] = [
    { id: "1", pattern: "Stefan", replacement: "Schtefan" },
    { id: "2", pattern: "KI", replacement: "Ka-Ih", caseSensitive: true },
  ];
  assertEquals(applyPronunciationLexicon("Hallo Stefan, meine KI läuft.", lexicon), "Hallo Schtefan, meine Ka-Ih läuft.");

  const script = `
[Szene: Regen in Sektor 4]

[Voss]
Das Schild wurde {umfahren|um-fahren}. [0.4s] Was sagt die KI?

[Lumen]
Stefan wartet draußen. [1.2s]
`;

  const result = parseScriptSegments(script, lexicon, "Voss");
  assertEquals(result.scenes, ["Regen in Sektor 4"]);
  assertEquals(result.segments.length, 3);

  assertEquals(result.segments[0].speaker, "Voss");
  assertEquals(result.segments[0].subtitleText, "Das Schild wurde umfahren.");
  assertEquals(result.segments[0].ttsText, "Das Schild wurde um-fahren.");
  assertEquals(result.segments[0].pauseAfterMs, 400);

  assertEquals(result.segments[1].speaker, "Voss");
  assertEquals(result.segments[1].subtitleText, "Was sagt die KI?");
  assertEquals(result.segments[1].ttsText, "Was sagt die Ka-Ih?");

  assertEquals(result.segments[2].speaker, "Lumen");
  assertEquals(result.segments[2].subtitleText, "Stefan wartet draußen.");
  assertEquals(result.segments[2].ttsText, "Schtefan wartet draußen.");
  assertEquals(result.segments[2].pauseAfterMs, 1200);
});
