/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { CornerKey, CornerPoints, Point2D } from "../types.ts";
import type { OpenCvGlobal, OpenCvMat } from "./types.ts";

declare const cv: OpenCvGlobal | undefined;

export function createClampedCanvas(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement, maxDim = 1920): HTMLCanvasElement {
  const w = (source as HTMLVideoElement).videoWidth || (source as HTMLImageElement).naturalWidth || source.width;
  const h = (source as HTMLVideoElement).videoHeight || (source as HTMLImageElement).naturalHeight || source.height;
  if (!w || !h) {
    const dummy = document.createElement("canvas");
    dummy.width = 640;
    dummy.height = 480;
    return dummy;
  }
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const targetW = Math.round(w * scale);
  const targetH = Math.round(h * scale);

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx?.drawImage(source, 0, 0, targetW, targetH);
  return canvas;
}

export interface CropOverlayParams {
  canvas: HTMLCanvasElement;
  sourceCanvas: HTMLCanvasElement;
  corners: CornerPoints;
  filterMode: "bw" | "grayscale" | "color";
  activeCorner: CornerKey | null;
}

/** Zeichnet das Vorschaubild inkl. Beschnitt-Polygon, Eck-Handles und Finger-Lupe. */
export function renderCropOverlay(params: CropOverlayParams): void {
  const { canvas, sourceCanvas, corners, filterMode, activeCorner } = params;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const scaleX = canvas.width / sourceCanvas.width;
  const scaleY = canvas.height / sourceCanvas.height;

  if (filterMode === "bw") {
    ctx.filter = "grayscale(100%) contrast(165%) brightness(105%)";
  } else if (filterMode === "grayscale") {
    ctx.filter = "grayscale(100%) contrast(120%)";
  } else {
    ctx.filter = "none";
  }

  ctx.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  ctx.filter = "none";

  const { topLeft, topRight, bottomRight, bottomLeft } = corners;
  const tl = { x: topLeft.x * scaleX, y: topLeft.y * scaleY };
  const tr = { x: topRight.x * scaleX, y: topRight.y * scaleY };
  const br = { x: bottomRight.x * scaleX, y: bottomRight.y * scaleY };
  const bl = { x: bottomLeft.x * scaleX, y: bottomLeft.y * scaleY };

  ctx.fillStyle = "rgba(0, 0, 0, 0.50)";
  ctx.beginPath();
  ctx.rect(0, 0, canvas.width, canvas.height);
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  ctx.fill("evenodd");

  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  ctx.fillStyle = "rgba(59, 130, 246, 0.20)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#3b82f6";
  ctx.stroke();

  const handleRadius = 14;
  const pointKeys: { key: CornerKey; point: Point2D }[] = [
    { key: "topLeft", point: tl },
    { key: "topRight", point: tr },
    { key: "bottomRight", point: br },
    { key: "bottomLeft", point: bl },
  ];

  pointKeys.forEach(({ key, point }) => {
    const isActive = activeCorner === key;
    ctx.beginPath();
    ctx.arc(point.x, point.y, handleRadius, 0, Math.PI * 2);
    ctx.fillStyle = isActive ? "#2563eb" : "#ffffff";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#3b82f6";
    ctx.stroke();
  });

  if (activeCorner && corners[activeCorner]) {
    drawCornerLoupe(ctx, canvas, sourceCanvas, corners[activeCorner], scaleX, scaleY);
  }
}

function drawCornerLoupe(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  sourceCanvas: HTMLCanvasElement,
  srcPoint: Point2D,
  scaleX: number,
  scaleY: number,
) {
  if (!sourceCanvas) return;
  const activeScreenPt = {
    x: srcPoint.x * scaleX,
    y: srcPoint.y * scaleY,
  };
  const loupeRadius = Math.round(Math.min(canvas.width, canvas.height) * 0.16);
  const zoom = 2.4;
  const margin = 16;

  const lx = activeScreenPt.x < canvas.width * 0.5 ? canvas.width - loupeRadius - margin : loupeRadius + margin;
  const ly = activeScreenPt.y < canvas.height * 0.5 ? canvas.height - loupeRadius - margin : loupeRadius + margin;

  const sampleRadius = loupeRadius / scaleX / zoom;
  const sx = srcPoint.x - sampleRadius;
  const sy = srcPoint.y - sampleRadius;
  const sSize = sampleRadius * 2;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(lx, ly, loupeRadius, 0, Math.PI * 2);
  ctx.fillStyle = "#000000";
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(lx, ly, loupeRadius, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = "#000000";
  ctx.fillRect(lx - loupeRadius, ly - loupeRadius, loupeRadius * 2, loupeRadius * 2);
  ctx.drawImage(
    sourceCanvas,
    sx,
    sy,
    sSize,
    sSize,
    lx - loupeRadius,
    ly - loupeRadius,
    loupeRadius * 2,
    loupeRadius * 2,
  );

  const crossArm = Math.max(24, Math.round(loupeRadius * 0.45));
  const crossWidth = Math.max(3, Math.round(loupeRadius * 0.045));
  const centerGap = Math.max(6, Math.round(crossWidth * 1.5));

  const drawCrosshairPath = () => {
    ctx.beginPath();
    ctx.moveTo(lx - crossArm, ly);
    ctx.lineTo(lx - centerGap, ly);
    ctx.moveTo(lx + centerGap, ly);
    ctx.lineTo(lx + crossArm, ly);
    ctx.moveTo(lx, ly - crossArm);
    ctx.lineTo(lx, ly - centerGap);
    ctx.moveTo(lx, ly + centerGap);
    ctx.lineTo(lx, ly + crossArm);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(lx, ly, centerGap, 0, Math.PI * 2);
    ctx.stroke();
  };

  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
  ctx.lineWidth = crossWidth + 3;
  drawCrosshairPath();

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = crossWidth;
  drawCrosshairPath();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(lx, ly, loupeRadius, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#3b82f6";
  ctx.stroke();
  ctx.restore();
}

export function extractPaperPerspective(
  sourceCanvas: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  corners: CornerPoints,
): HTMLCanvasElement {
  if (typeof cv !== "undefined" && cv.Mat && corners) {
    let srcMat: OpenCvMat | null = null,
      dstMat: OpenCvMat | null = null,
      M: OpenCvMat | null = null,
      srcPts: OpenCvMat | null = null,
      dstPts: OpenCvMat | null = null;
    try {
      srcMat = cv.imread(sourceCanvas);
      dstMat = new cv.Mat();
      const { topLeft, topRight, bottomRight, bottomLeft } = corners;
      srcPts = cv.matFromArray(4, 1, cv.CV_32FC2, [
        topLeft.x,
        topLeft.y,
        topRight.x,
        topRight.y,
        bottomRight.x,
        bottomRight.y,
        bottomLeft.x,
        bottomLeft.y,
      ]);
      dstPts = cv.matFromArray(4, 1, cv.CV_32FC2, [
        0,
        0,
        targetWidth,
        0,
        targetWidth,
        targetHeight,
        0,
        targetHeight,
      ]);
      M = cv.getPerspectiveTransform(srcPts, dstPts);
      const dsize = new cv.Size(targetWidth, targetHeight);
      cv.warpPerspective(
        srcMat,
        dstMat,
        M,
        dsize,
        cv.INTER_LINEAR,
        cv.BORDER_CONSTANT,
        new cv.Scalar(255, 255, 255, 255),
      );
      const outCanvas = document.createElement("canvas");
      outCanvas.width = targetWidth;
      outCanvas.height = targetHeight;
      cv.imshow(outCanvas, dstMat);
      return outCanvas;
    } catch (err) {
      console.warn("Perspective warp failed:", err);
    } finally {
      srcMat?.delete();
      dstMat?.delete();
      M?.delete();
      srcPts?.delete();
      dstPts?.delete();
    }
  }

  const { topLeft, topRight, bottomLeft, bottomRight } = corners;
  const minX = Math.min(topLeft.x, bottomLeft.x);
  const maxX = Math.max(topRight.x, bottomRight.x);
  const minY = Math.min(topLeft.y, topRight.y);
  const maxY = Math.max(bottomLeft.y, bottomRight.y);
  const cropW = Math.max(10, maxX - minX);
  const cropH = Math.max(10, maxY - minY);

  const out = document.createElement("canvas");
  out.width = targetWidth;
  out.height = targetHeight;
  const ctx = out.getContext("2d");
  ctx?.drawImage(sourceCanvas, minX, minY, cropW, cropH, 0, 0, targetWidth, targetHeight);
  return out;
}

export function applyReceiptFilter(canvas: HTMLCanvasElement, mode: "bw" | "grayscale" | "color" = "bw"): HTMLCanvasElement {
  if (mode === "color") return canvas;

  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext("2d");
  if (!ctx) return canvas;
  ctx.drawImage(canvas, 0, 0);

  const imgData = ctx.getImageData(0, 0, out.width, out.height);
  const d = imgData.data;

  const grays = new Uint8Array(d.length / 4);
  const hist = new Int32Array(256);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    grays[j] = g;
    hist[g]++;
  }

  if (mode === "bw") {
    const total = grays.length;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];

    let sumB = 0;
    let wB = 0;
    let varMax = 0;
    let threshold = 135;

    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;

      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const varBetween = wB * wF * (mB - mF) * (mB - mF);

      if (varBetween > varMax) {
        varMax = varBetween;
        threshold = t;
      }
    }

    const activeThresh = Math.max(80, Math.min(200, threshold - 5));
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      const val = grays[j] > activeThresh ? 255 : 0;
      d[i] = d[i + 1] = d[i + 2] = val;
    }
  } else {
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      const g = grays[j];
      const contrastG = Math.max(0, Math.min(255, Math.round((g - 128) * 1.25 + 128)));
      d[i] = d[i + 1] = d[i + 2] = contrastG;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}
