/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { PDFDocument } from "pdf-lib";

function parseBase64DataUrl(
  dataUrl: string,
): { format: "png" | "jpeg"; bytes: Uint8Array } {
  const matches = dataUrl.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/);
  if (!matches) {
    // Falls reines Base64 ohne Prefix übergeben wurde, als jpeg interpretieren
    const clean = dataUrl.replace(/\s/g, "");
    const binaryStr = atob(clean);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return { format: "jpeg", bytes };
  }

  const mime = matches[1].toLowerCase();
  const format = mime === "png" ? "png" : "jpeg";
  const binaryStr = atob(matches[2]);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return { format, bytes };
}

// Standard DIN A4 in PDF-Punkten (72 DPI)
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 12;

/**
 * Erstellt aus einer Liste von Base64-Bildern (Seiten) ein mehrseitiges PDF-Dokument.
 * Normiert alle Seiten auf einheitliches DIN-A4-Format (Hoch- oder Querformat je nach Bildorientierung)
 * und passt das Bild proportional und zentriert ein.
 */
export async function createPdfFromImages(
  imagesBase64: string[],
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();

  for (const imgData of imagesBase64) {
    if (!imgData) continue;
    const { format, bytes } = parseBase64DataUrl(imgData);

    const embeddedImage = format === "png" ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);

    const { width: imgW, height: imgH } = embeddedImage.scale(1);
    const isLandscape = imgW > imgH;
    const pageW = isLandscape ? A4_HEIGHT : A4_WIDTH;
    const pageH = isLandscape ? A4_WIDTH : A4_HEIGHT;

    const availW = pageW - PAGE_MARGIN * 2;
    const availH = pageH - PAGE_MARGIN * 2;
    const scale = Math.min(availW / imgW, availH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    const page = pdfDoc.addPage([pageW, pageH]);
    page.drawImage(embeddedImage, {
      x,
      y,
      width: drawW,
      height: drawH,
    });
  }

  return await pdfDoc.save();
}
