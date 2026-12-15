/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureDir } from "@std/fs";
import { basename, dirname, join } from "@std/path";
import { parse as parseYaml } from "@std/yaml";
import { createPdfFromImages } from "../pdf.ts";
import { type DocumentMetadata, documentMetadataSchema, type SaveDocumentPayload } from "../types.ts";
import {
  DOCUMENTS_DIR,
  getSidecarRelPath,
  initStorage,
  moveFileIfExists,
  resolveDocPathSafe,
  sanitizeFilename,
  sanitizeSubpath,
  serializeMetadataYaml,
} from "./paths.ts";

export async function listAllDocuments(): Promise<DocumentMetadata[]> {
  await initStorage();
  const byId = new Map<string, DocumentMetadata>();

  async function scanDir(currentDir: string) {
    try {
      for await (const entry of Deno.readDir(currentDir)) {
        const fullPath = join(currentDir, entry.name);
        if (entry.isDirectory && !entry.name.startsWith(".")) {
          await scanDir(fullPath);
          continue;
        }
        if (!entry.isFile) continue;

        const isYaml = entry.name.endsWith(".yaml") || entry.name.endsWith(".yml");
        const isJson = entry.name.endsWith(".json");
        if (!isYaml && !isJson) continue;

        try {
          const content = await Deno.readTextFile(fullPath);
          const parsed = isYaml ? parseYaml(content) : JSON.parse(content);
          const validated = documentMetadataSchema.safeParse(parsed);
          if (!validated.success) continue;

          // YAML hat Vorrang vor Legacy-JSON bei gleicher Dokument-ID
          if (isYaml || !byId.has(validated.data.id)) {
            byId.set(validated.data.id, validated.data);
          }
        } catch (err) {
          console.warn(`Fehler beim Lesen von ${entry.name}:`, err);
        }
      }
    } catch {
      // ignore
    }
  }

  await scanDir(DOCUMENTS_DIR);

  // Sortiere absteigend nach Datum oder Erstellungszeit
  return Array.from(byId.values()).sort((a, b) => {
    const dateA = a.date || a.createdAt;
    const dateB = b.date || b.createdAt;
    return dateB.localeCompare(dateA);
  });
}

export async function getDocumentById(
  id: string,
): Promise<DocumentMetadata | null> {
  const documents = await listAllDocuments();
  return documents.find((doc) => doc.id === id) ?? null;
}

export async function saveDocument(
  payload: SaveDocumentPayload,
): Promise<DocumentMetadata> {
  await initStorage();

  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const datePrefix = payload.date || nowIso.split("T")[0];
  const safeTitle = sanitizeFilename(payload.title || "Dokument");
  const baseName = `${datePrefix}_${safeTitle}_${id.slice(0, 8)}`;

  const safeTargetDir = sanitizeSubpath(payload.targetPath);
  const targetDir = safeTargetDir ? join(DOCUMENTS_DIR, safeTargetDir) : DOCUMENTS_DIR;
  await ensureDir(targetDir);

  const pdfFileName = `${baseName}.pdf`;
  const yamlFileName = `${baseName}.yaml`;

  const pdfRelPath = safeTargetDir ? `${safeTargetDir}/${pdfFileName}` : pdfFileName;
  const yamlRelPath = safeTargetDir ? `${safeTargetDir}/${yamlFileName}` : yamlFileName;

  const pdfFullPath = join(targetDir, pdfFileName);
  const yamlFullPath = join(targetDir, yamlFileName);

  const pages = payload.pages ?? [];
  if (!payload.pdfBytes && pages.length === 0) {
    throw new Error("Weder Seitenbilder noch PDF-Daten vorhanden");
  }

  // 1. Original-PDF speichern oder PDF aus Seitenbildern erzeugen
  const pdfBytes = payload.pdfBytes ?? (await createPdfFromImages(pages));
  await Deno.writeFile(pdfFullPath, pdfBytes);

  // 1b. Seite 1 als kompakte Bild-Vorschau ablegen (falls Seitenbilder vorhanden)
  if (pages.length > 0) {
    await saveFirstPagePreview(targetDir, baseName, pages[0]).catch(() => undefined);
  }

  // 2. Metadaten-Objekt erzeugen & validieren
  const metadata: DocumentMetadata = {
    id,
    title: payload.title || "Unbenanntes Dokument",
    category: payload.category || "Sonstiges",
    date: payload.date,
    createdAt: nowIso,
    sender: payload.sender,
    recipient: payload.recipient,
    totalAmount: payload.totalAmount,
    currency: "EUR",
    dueDate: payload.dueDate,
    tags: payload.tags || [],
    summary: payload.summary || "",
    ocrText: payload.ocrText || "",
    pageCount: payload.pageCount ?? (pages.length || 1),
    targetPath: safeTargetDir,
    fileNamePdf: pdfRelPath,
    fileNameYaml: yamlRelPath,
    reviewed: payload.reviewed,
    inactive: payload.inactive,
  };

  const validated = documentMetadataSchema.parse(metadata);

  // 3. Sidecar YAML schreiben
  await Deno.writeTextFile(yamlFullPath, serializeMetadataYaml(validated));

  return validated;
}

export async function updateDocumentMetadata(
  id: string,
  updatedData: Partial<DocumentMetadata>,
): Promise<DocumentMetadata | null> {
  const existing = await getDocumentById(id);
  if (!existing) return null;

  const oldYamlRelPath = existing.fileNameYaml ||
    (existing.fileNameJson ? existing.fileNameJson.replace(/\.json$/i, ".yaml") : getSidecarRelPath(existing));

  const currentTargetPath = sanitizeSubpath(existing.targetPath ?? "");
  const hasTargetChange = updatedData.targetPath !== undefined &&
    sanitizeSubpath(updatedData.targetPath) !== currentTargetPath;
  const nextTargetPath = hasTargetChange ? sanitizeSubpath(updatedData.targetPath) : existing.targetPath;

  let nextPdfRelPath = existing.fileNamePdf;
  let nextYamlRelPath = oldYamlRelPath;

  if (hasTargetChange) {
    const cleanTarget = nextTargetPath ?? "";
    const pdfName = basename(existing.fileNamePdf);
    const yamlName = basename(oldYamlRelPath);
    nextPdfRelPath = cleanTarget ? `${cleanTarget}/${pdfName}` : pdfName;
    nextYamlRelPath = cleanTarget ? `${cleanTarget}/${yamlName}` : yamlName;

    const oldPdfFull = resolveDocPathSafe(existing.fileNamePdf);
    const nextPdfFull = resolveDocPathSafe(nextPdfRelPath);
    if (!oldPdfFull || !nextPdfFull) {
      throw new Error("Ungültiger Zielpfad");
    }
    await ensureDir(dirname(nextPdfFull));
    await Deno.rename(oldPdfFull, nextPdfFull);

    for (const ext of [".preview.jpg", ".preview.png"]) {
      await moveFileIfExists(
        existing.fileNamePdf.replace(/\.pdf$/i, ext),
        nextPdfRelPath.replace(/\.pdf$/i, ext),
      );
    }
  }

  const nextYamlFullPath = resolveDocPathSafe(nextYamlRelPath);
  if (!nextYamlFullPath) {
    throw new Error("Ungültiger Sidecar-Dateipfad");
  }

  const merged: DocumentMetadata = {
    ...existing,
    ...updatedData,
    targetPath: nextTargetPath,
    fileNamePdf: nextPdfRelPath,
    fileNameYaml: nextYamlRelPath,
    fileNameJson: undefined,
  };
  const validated = documentMetadataSchema.parse(merged);

  await Deno.writeTextFile(nextYamlFullPath, serializeMetadataYaml(validated));

  if (hasTargetChange && oldYamlRelPath !== nextYamlRelPath) {
    const oldYamlFull = resolveDocPathSafe(oldYamlRelPath);
    if (oldYamlFull) {
      try {
        await Deno.remove(oldYamlFull);
      } catch {
        // ignoriere falls altes YAML nicht mehr existiert
      }
    }
  }

  if (existing.fileNameJson && existing.fileNameJson !== nextYamlRelPath) {
    const oldJsonFull = resolveDocPathSafe(existing.fileNameJson);
    if (oldJsonFull) {
      try {
        await Deno.remove(oldJsonFull);
      } catch {
        // ignoriere falls altes JSON nicht mehr existiert
      }
    }
  }

  return validated;
}

export async function deleteDocument(id: string): Promise<boolean> {
  const doc = await getDocumentById(id);
  if (!doc) return false;

  const pdfFullPath = resolveDocPathSafe(doc.fileNamePdf);
  const sidecarPaths = [doc.fileNameYaml, doc.fileNameJson].filter((p): p is string => Boolean(p));

  if (pdfFullPath) {
    try {
      await Deno.remove(pdfFullPath);
    } catch {
      // ignoriere falls PDF schon gelöscht
    }
  }

  for (const relSidecar of sidecarPaths) {
    const sidecarFull = resolveDocPathSafe(relSidecar);
    if (!sidecarFull) continue;
    try {
      await Deno.remove(sidecarFull);
    } catch {
      // ignoriere
    }
  }

  for (const ext of [".preview.jpg", ".preview.png"]) {
    const previewFull = resolveDocPathSafe(doc.fileNamePdf.replace(/\.pdf$/i, ext));
    if (!previewFull) continue;
    try {
      await Deno.remove(previewFull);
    } catch {
      // ignoriere
    }
  }

  return true;
}

async function saveFirstPagePreview(
  targetDir: string,
  baseName: string,
  firstPageDataUrl: string,
): Promise<void> {
  const match = firstPageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
  const mime = match ? match[1].toLowerCase() : "image/jpeg";
  const b64 = match ? match[2] : firstPageDataUrl;
  const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const ext = mime.includes("png") ? ".preview.png" : ".preview.jpg";
  await Deno.writeFile(join(targetDir, `${baseName}${ext}`), raw);
}

async function generatePdfPreviewJpeg(pdfFullPath: string, previewPrefix: string): Promise<Uint8Array | null> {
  try {
    const cmd = new Deno.Command("pdftoppm", {
      args: ["-jpeg", "-f", "1", "-l", "1", "-scale-to", "1200", "-singlefile", pdfFullPath, previewPrefix],
      stdout: "null",
      stderr: "piped",
    });
    const output = await cmd.output();
    if (!output.success) {
      return null;
    }
    return await Deno.readFile(`${previewPrefix}.jpg`);
  } catch {
    return null;
  }
}

export async function getDocumentPreviewBytes(
  relPdfPath: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  const normalized = relPdfPath.replace(/\\/g, "/");
  if (!normalized || normalized.includes("..") || normalized.startsWith("/")) {
    return null;
  }

  const base = normalized.replace(/\.pdf$/i, "");
  for (
    const [ext, contentType] of [
      [".preview.jpg", "image/jpeg"],
      [".preview.png", "image/png"],
    ] as const
  ) {
    const fullPath = join(DOCUMENTS_DIR, `${base}${ext}`);
    try {
      const data = await Deno.readFile(fullPath);
      return { data, contentType };
    } catch {
      // next candidate
    }
  }

  if (normalized.toLowerCase().endsWith(".pdf")) {
    const pdfFullPath = join(DOCUMENTS_DIR, normalized);
    const previewPrefix = join(DOCUMENTS_DIR, `${base}.preview`);
    const generated = await generatePdfPreviewJpeg(pdfFullPath, previewPrefix);
    if (generated) {
      return { data: generated, contentType: "image/jpeg" };
    }
  }

  return null;
}

export async function getDocumentPdfBytes(
  relFilePath: string,
): Promise<Uint8Array | null> {
  // Sicherheits-Check gegen Directory Traversal
  const normalized = relFilePath.replace(/\\/g, "/");
  if (normalized.includes("..") || normalized.startsWith("/")) {
    return null;
  }
  const filePath = join(DOCUMENTS_DIR, normalized);
  try {
    return await Deno.readFile(filePath);
  } catch {
    return null;
  }
}
