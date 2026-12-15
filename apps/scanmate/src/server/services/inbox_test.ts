/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals, assertExists, assertRejects, assertStringIncludes } from "@std/assert";
import { join } from "@std/path";
import { PDFDocument } from "pdf-lib";

Deno.test("processInboxOnce - imports valid PDF, moves invalid file to .error, ignores temp/hidden files", async () => {
  const tempRoot = await Deno.makeTempDir({ prefix: "scanmate-inbox-test-" });
  const tempDataDir = join(tempRoot, "documents");
  const tempInboxDir = join(tempRoot, "inbox");
  await Deno.mkdir(tempDataDir, { recursive: true });
  await Deno.mkdir(tempInboxDir, { recursive: true });

  Deno.env.set("SCANMATE_DATA_DIR", tempDataDir);
  const { processInboxOnce } = await import("./inbox.ts");
  const { clearPendingScans, listPendingScans } = await import("./storage.ts");

  try {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage([200, 200]);
    const pdfBytes = await pdfDoc.save();

    await Deno.writeFile(join(tempInboxDir, "Rechnung_Test.pdf"), pdfBytes);
    await Deno.writeTextFile(join(tempInboxDir, "kaputt.pdf"), "not-a-pdf");
    await Deno.writeTextFile(join(tempInboxDir, ".DS_Store"), "hidden");
    await Deno.writeTextFile(join(tempInboxDir, "laufend.pdf.part"), "partial");

    const result = await processInboxOnce(tempInboxDir);
    assertEquals(result, { imported: 1, failed: 1 });

    // Identisches PDF erneut ablegen -> muss als Duplikat übersprungen werden
    await Deno.writeFile(join(tempInboxDir, "Rechnung_Test_Kopie.pdf"), pdfBytes);
    const dupeResult = await processInboxOnce(tempInboxDir);
    assertEquals(dupeResult, { imported: 0, failed: 0 });

    // Gültiges PDF wurde aus Inbox entfernt und liegt genau 1x in .pending
    const pending = await listPendingScans();
    assertEquals(pending.length, 1);
    assertEquals(pending[0].label, "Rechnung_Test");
    assertEquals(pending[0].pageCount, 1);

    // Restliche Dateien prüfen
    const inboxEntries: string[] = [];
    for await (const entry of Deno.readDir(tempInboxDir)) {
      inboxEntries.push(entry.name);
    }
    assertEquals(inboxEntries.includes("Rechnung_Test.pdf"), false);
    assertEquals(inboxEntries.includes("kaputt.pdf"), false);
    assertEquals(inboxEntries.includes(".DS_Store"), true);
    assertEquals(inboxEntries.includes("laufend.pdf.part"), true);
    assertEquals(inboxEntries.includes(".error"), true);

    const errorEntries: string[] = [];
    for await (const entry of Deno.readDir(join(tempInboxDir, ".error"))) {
      errorEntries.push(entry.name);
    }
    const moved = errorEntries.find((name) => name.endsWith("_kaputt.pdf"));
    assertExists(moved);

    // Queue komplett leeren
    const cleared = await clearPendingScans();
    assertEquals(cleared, 1);
    assertEquals((await listPendingScans()).length, 0);
  } finally {
    await Deno.remove(tempRoot, { recursive: true });
  }
});

Deno.test("processInboxOnce - converts Office/Text file via LibreOffice to pending PDF and rejects invalid extension", async () => {
  const tempRoot = await Deno.makeTempDir({ prefix: "scanmate-inbox-office-test-" });
  const tempDataDir = join(tempRoot, "documents");
  const tempInboxDir = join(tempRoot, "inbox");
  await Deno.mkdir(tempDataDir, { recursive: true });
  await Deno.mkdir(tempInboxDir, { recursive: true });

  Deno.env.set("SCANMATE_DATA_DIR", tempDataDir);
  const { convertOfficeToPdf } = await import("./office.ts");
  const { processInboxOnce } = await import("./inbox.ts");
  const { clearPendingScans, getPendingScan, listPendingScans } = await import("./storage.ts");

  try {
    await assertRejects(
      () => convertOfficeToPdf(join(tempInboxDir, "archiv.zip")),
      Error,
      "Nicht unterstützte Office-Erweiterung",
    );

    await Deno.writeTextFile(join(tempInboxDir, "Notiz_Test.txt"), "Hallo ScanMate Office Test\nZeile 2");
    const result = await processInboxOnce(tempInboxDir);
    assertEquals(result, { imported: 1, failed: 0 });

    const pending = await listPendingScans();
    assertEquals(pending.length, 1);
    assertEquals(pending[0].label, "Notiz_Test");

    const full = await getPendingScan(pending[0].id);
    assertExists(full?.pdfBase64);
    assertExists(full?.extractedText);
    assertStringIncludes(full.extractedText, "Hallo ScanMate Office Test");

    // Prüfen, dass das erzeugte PDF von pdf-lib geparst werden kann
    const pdfBytes = Uint8Array.from(atob(full.pdfBase64), (c) => c.charCodeAt(0));
    const parsedPdf = await PDFDocument.load(pdfBytes);
    assertEquals(parsedPdf.getPageCount(), 1);

    await clearPendingScans();
  } finally {
    await Deno.remove(tempRoot, { recursive: true });
  }
});
