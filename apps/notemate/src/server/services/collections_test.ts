/**
 * @project Sleipnir Stack / Notemate Collections Tests
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals, assertRejects } from "@std/assert";
import { CollectionStorage } from "./collections.ts";

Deno.test("CollectionStorage - supports all field types, validation, query and CSV export", async () => {
  const tmpDir = await Deno.makeTempDir();
  try {
    const storage = new CollectionStorage({ dataDir: tmpDir });

    const created = await storage.createCollection({
      title: "Zähler & Messwerte",
      fields: [
        { key: "datum", label: "Datum", type: "date", required: true },
        { key: "zeit", label: "Zeitstempel", type: "datetime" },
        { key: "stand", label: "Stand", type: "number", unit: "kWh", required: true },
        { key: "kosten", label: "Kosten", type: "currency", unit: "EUR" },
        { key: "tage", label: "Tage", type: "integer" },
        { key: "notiz", label: "Notiz", type: "string" },
        { key: "tags", label: "Tags", type: "list-of-x", itemType: "string" },
        { key: "werte", label: "Messwerte", type: "list-of-x", itemType: "integer" },
      ],
    });

    assertEquals(created.id, "zaehler-messwerte");

    const entry = await storage.addEntry(created.id, {
      datum: "2026-11-02",
      zeit: "2026-11-02T14:30",
      stand: "38,803",
      kosten: "12,50 €",
      tage: "247",
      notiz: "Ablesung Herbst",
      tags: "strom, hauptzaehler",
      werte: ["10", 20, "30"],
    });

    assertEquals(entry.data.datum, "2026-11-02");
    assertEquals(entry.data.stand, 38.803);
    assertEquals(entry.data.kosten, 12.5);
    assertEquals(entry.data.tage, 247);
    assertEquals(entry.data.tags, ["strom", "hauptzaehler"]);
    assertEquals(entry.data.werte, [10, 20, 30]);

    // Rejects invalid integer and invalid date
    await assertRejects(
      () =>
        storage.addEntry(created.id, {
          datum: "2026-02-30",
          stand: 100,
        }),
    );
    await assertRejects(
      () =>
        storage.addEntry(created.id, {
          datum: "2026-11-03",
          stand: 100,
          tage: 12.5,
        }),
    );

    const queried = await storage.queryEntries(created.id, { query: "herbst" });
    assertEquals(queried.total, 1);

    const csv = await storage.exportCsv(created.id);
    assertEquals(csv.includes("datum;zeit;stand;kosten;tage;notiz;tags;werte"), true);
    assertEquals(csv.includes("2026-11-02;2026-11-02T14:30;38.803;12.5;247;Ablesung Herbst"), true);
  } finally {
    await Deno.remove(tmpDir, { recursive: true });
  }
});
