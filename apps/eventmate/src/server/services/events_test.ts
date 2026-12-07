/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals } from "@std/assert";
import { deleteEventById, ingestEvent, listEvents, updateEventStatus } from "./events.ts";

Deno.test("eventmate - ingestEvent deduplicates open events and supports status lifecycle", async () => {
  const tempDir = await Deno.makeTempDir({ prefix: "eventmate-test-" });
  const prevDir = Deno.env.get("EVENTMATE_DATA_DIR");
  Deno.env.set("EVENTMATE_DATA_DIR", tempDir);

  try {
    const first = await ingestEvent({
      source: "skaldmate",
      severity: "warning",
      category: "consistency",
      title: "2 lose Enden",
      dedupeKey: "test-dedupe-1",
    });
    assertEquals(first.deduplicated, false);
    assertEquals(first.shouldNotify, false);
    assertEquals(first.event.count, 1);

    const second = await ingestEvent({
      source: "skaldmate",
      severity: "critical",
      category: "consistency",
      title: "3 lose Enden",
      dedupeKey: "test-dedupe-1",
    });
    assertEquals(second.deduplicated, true);
    assertEquals(second.shouldNotify, true);
    assertEquals(second.event.count, 2);
    assertEquals(second.event.severity, "critical");

    const acked = await updateEventStatus(first.event.id, "acknowledged");
    assertEquals(acked?.status, "acknowledged");

    const list = await listEvents({ status: "acknowledged" });
    assertEquals(list.events.length, 1);

    const deleted = await deleteEventById(first.event.id);
    assertEquals(deleted, true);

    const infoNoPush = await ingestEvent({
      source: "homemate",
      severity: "info",
      category: "home",
      title: "Nur Liste",
    });
    assertEquals(infoNoPush.shouldNotify, false);

    const infoWithPush = await ingestEvent({
      source: "homemate",
      severity: "info",
      category: "home",
      title: "Info mit Push",
      push: true,
    });
    assertEquals(infoWithPush.shouldNotify, true);
  } finally {
    if (prevDir === undefined) {
      Deno.env.delete("EVENTMATE_DATA_DIR");
    } else {
      Deno.env.set("EVENTMATE_DATA_DIR", prevDir);
    }
    await Deno.remove(tempDir, { recursive: true });
  }
});
