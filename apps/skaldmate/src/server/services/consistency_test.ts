/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { cleanupOrphanedSkaldAssets, runSkaldConsistencyCheck } from "./consistency.ts";
import { saveAssetBytes, saveScene } from "./storage.ts";

Deno.test("skaldmate consistency - detects dangling scene references and cleans orphaned assets", async () => {
  const tempDir = await Deno.makeTempDir({ prefix: "skald-consistency-test-" });
  const prevDir = Deno.env.get("SKALDMATE_DATA_DIR");
  Deno.env.set("SKALDMATE_DATA_DIR", tempDir);

  try {
    await saveScene({
      id: "broken-scene",
      title: "Kaputte Szene",
      locationId: "missing-loc",
      characterIds: ["missing-char"],
      gameMasterId: "chronist",
      openingMessage: "",
      sceneState: "",
      inventory: [],
      gmNotes: "",
    });
    await saveAssetBytes("orphan-image.png", new Uint8Array([1, 2, 3, 4]));

    const report = await runSkaldConsistencyCheck();
    assertEquals(report.ok, false);
    assertEquals(report.issues.length >= 2, true);
    assertEquals(report.orphanedAssets.includes("orphan-image.png"), true);

    const cleanup = await cleanupOrphanedSkaldAssets();
    assertEquals(cleanup.deleted.includes("orphan-image.png"), true);

    const afterCleanup = await runSkaldConsistencyCheck();
    assertEquals(afterCleanup.orphanedAssets.includes("orphan-image.png"), false);
  } finally {
    if (prevDir === undefined) {
      Deno.env.delete("SKALDMATE_DATA_DIR");
    } else {
      Deno.env.set("SKALDMATE_DATA_DIR", prevDir);
    }
    await Deno.remove(tempDir, { recursive: true });
  }
});
