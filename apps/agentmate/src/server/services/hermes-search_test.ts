/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { join } from "node:path";
import { HermesSearchService } from "./hermes-search.ts";

async function createSampleTree(root: string): Promise<void> {
  const dirs = [
    "music/alben/Schandmaul",
    "video/filme",
    "video/private",
    "literatur/belletristik/terry_pratchett",
    "literatur/private",
    "images/Emma Taufe",
    "dokumente/Hausbau",
    "stefan",
  ];
  for (const d of dirs) {
    await Deno.mkdir(join(root, d), { recursive: true });
  }

  await Deno.writeTextFile(join(root, "music/alben/Schandmaul/01_Sturmnacht.mp3"), "mp3");
  await Deno.writeTextFile(join(root, "music/alben/Schandmaul/cover.jpg"), "jpg");
  await Deno.writeTextFile(join(root, "video/filme/Firefly_Pilot.mp4"), "mp4");
  await Deno.writeTextFile(join(root, "video/private/Geheim.mp4"), "secret");
  await Deno.writeTextFile(join(root, "literatur/belletristik/terry_pratchett/Gevatter_Tod.epub"), "epub");
  await Deno.writeTextFile(join(root, "literatur/private/Secret.pdf"), "secret");
  await Deno.writeTextFile(join(root, "images/Emma Taufe/IMG_001.jpg"), "jpg");
  await Deno.writeTextFile(join(root, "images/Emma Taufe/IMG_002.jpg"), "jpg");
  await Deno.writeTextFile(join(root, "dokumente/Hausbau/Baugenehmigung.pdf"), "pdf");
  await Deno.writeTextFile(join(root, "stefan/Privatnotiz.txt"), "private");
}

Deno.test("HermesSearchService indexes segments, excludes private/, and generates media/album links", async () => {
  const tmpDir = await Deno.makeTempDir();
  try {
    await createSampleTree(tmpDir);
    const service = new HermesSearchService({
      dataDir: tmpDir,
      baseUrl: "https://mate.fiurthorn.de/data",
      indexPath: join(tmpDir, "index.json"),
    });

    // Music hit should include vlcUrl and ignore cover.jpg
    const musicHits = await service.search("Sturmnacht", "music");
    assertEquals(musicHits.length, 1);
    assertEquals(musicHits[0].url, "https://mate.fiurthorn.de/data/music/alben/Schandmaul/01_Sturmnacht.mp3");
    assertEquals(musicHits[0].vlcUrl, "vlc://https://mate.fiurthorn.de/data/music/alben/Schandmaul/01_Sturmnacht.mp3");

    const coverHits = await service.search("cover", "music");
    assertEquals(coverHits.length, 0);

    // Images should index album folder only, not individual IMG_001.jpg
    const imgHits = await service.search("Emma", "images");
    assertEquals(imgHits.length, 1);
    assertEquals(imgHits[0].kind, "album");
    assertEquals(imgHits[0].itemCount, 2);
    assertEquals(imgHits[0].url, "https://mate.fiurthorn.de/data/images/Emma%20Taufe/");
    assertEquals(imgHits[0].vlcUrl, undefined);

    const jpgHits = await service.search("IMG_001", "images");
    assertEquals(jpgHits.length, 0);

    // Literature book hit
    const bookHits = await service.search("Gevatter", "literatur");
    assertEquals(bookHits.length, 1);
    assertEquals(bookHits[0].ext, ".epub");
    assertEquals(bookHits[0].vlcUrl, undefined);

    // private/ and stefan/ must be excluded
    assertEquals((await service.search("Geheim")).length, 0);
    assertEquals((await service.search("Privatnotiz")).length, 0);
  } finally {
    await Deno.remove(tmpDir, { recursive: true });
  }
});
