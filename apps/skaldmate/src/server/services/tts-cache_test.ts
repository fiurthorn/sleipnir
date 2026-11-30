/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import {
  computeTtsCacheHash,
  isValidWavBytes,
  readSessionAudioExportFile,
  readTtsDiskCache,
  saveSessionAudioExport,
  writeFileAtomic,
  writeTtsDiskCache,
} from "./tts-cache.ts";

function buildMinimalWavBytes(): Uint8Array {
  const bytes = new Uint8Array(46);
  const view = new DataView(bytes.buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[off + i] = s.charCodeAt(i);
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 38, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 44100, true);
  view.setUint32(28, 88200, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, 2, true);
  return bytes;
}

Deno.test("tts-cache - writes atomically, validates WAV integrity, and persists session export", async () => {
  const tmpDir = await Deno.makeTempDir();
  const prevDir = Deno.env.get("SKALDMATE_DATA_DIR");
  Deno.env.set("SKALDMATE_DATA_DIR", tmpDir);

  try {
    const hash = await computeTtsCacheHash("F1", "Hallo Welt");
    const wav = buildMinimalWavBytes();
    assertEquals(isValidWavBytes(wav), true);
    assertEquals(isValidWavBytes(new Uint8Array([1, 2, 3])), false);

    await writeTtsDiskCache(hash, wav);
    const loaded = await readTtsDiskCache(hash);
    assertEquals(loaded?.length, wav.length);

    // Corrupt file must be rejected and cleaned up
    const corruptHash = await computeTtsCacheHash("F1", "Kaputt");
    await writeFileAtomic(join(tmpDir, ".tts-cache", `${corruptHash}.wav`), new Uint8Array(50));
    assertEquals(await readTtsDiskCache(corruptHash), null);

    // Session audio export atomic write & read
    const mp3Stub = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00]);
    await saveSessionAudioExport("sess-1", "test-story.mp3", "audio/mpeg", mp3Stub);
    const exported = await readSessionAudioExportFile("sess-1");
    assertEquals(exported?.meta.fileName, "test-story.mp3");
    assertEquals(exported?.bytes.length, mp3Stub.length);
  } finally {
    if (prevDir === undefined) Deno.env.delete("SKALDMATE_DATA_DIR");
    else Deno.env.set("SKALDMATE_DATA_DIR", prevDir);
    await Deno.remove(tmpDir, { recursive: true }).catch(() => {});
  }
});
