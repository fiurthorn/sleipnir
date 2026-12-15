/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { CornerPoints, Point2D } from "../types.ts";
import type { OpenCvGlobal, OpenCvMat } from "./types.ts";

declare const cv: OpenCvGlobal | undefined;

export function sortCornerPoints(pts: Point2D[]): CornerPoints | null {
  if (!pts || pts.length !== 4) return null;
  const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4;
  const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4;

  const withAngles = pts.map((p) => ({
    x: p.x,
    y: p.y,
    angle: Math.atan2(p.y - cy, p.x - cx),
  }));
  withAngles.sort((a, b) => a.angle - b.angle);

  let bestIdx = 0;
  let minSum = Infinity;
  withAngles.forEach((p, idx) => {
    const sum = p.x + p.y;
    if (sum < minSum) {
      minSum = sum;
      bestIdx = idx;
    }
  });

  const ordered = [
    withAngles[bestIdx],
    withAngles[(bestIdx + 1) % 4],
    withAngles[(bestIdx + 2) % 4],
    withAngles[(bestIdx + 3) % 4],
  ];

  return {
    topLeft: { x: Math.round(ordered[0].x), y: Math.round(ordered[0].y) },
    topRight: { x: Math.round(ordered[1].x), y: Math.round(ordered[1].y) },
    bottomRight: { x: Math.round(ordered[2].x), y: Math.round(ordered[2].y) },
    bottomLeft: { x: Math.round(ordered[3].x), y: Math.round(ordered[3].y) },
  };
}

export function sanitizeAutoCorners(corners: CornerPoints, w: number, h: number): CornerPoints | null {
  const padX = Math.max(16, Math.round(w * 0.025));
  const padY = Math.max(16, Math.round(h * 0.025));
  const clamp = (pt: Point2D): Point2D => ({
    x: Math.max(padX, Math.min(w - padX, Math.round(pt.x))),
    y: Math.max(padY, Math.min(h - padY, Math.round(pt.y))),
  });

  const sanitized: CornerPoints = {
    topLeft: clamp(corners.topLeft),
    topRight: clamp(corners.topRight),
    bottomRight: clamp(corners.bottomRight),
    bottomLeft: clamp(corners.bottomLeft),
  };

  const pts = [sanitized.topLeft, sanitized.topRight, sanitized.bottomRight, sanitized.bottomLeft];
  const minCornerDist = Math.min(w, h) * 0.12;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < minCornerDist) {
        return null;
      }
    }
  }

  return sanitized;
}

export function findQuadInBinaryMat(binaryMat: OpenCvMat, scale: number, origW: number, origH: number): CornerPoints | null {
  if (typeof cv === "undefined") return null;
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  try {
    cv.findContours(binaryMat, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const totalArea = binaryMat.rows * binaryMat.cols;
    const minArea = totalArea * 0.15;
    const maxArea = totalArea * 0.98;

    const candidates: { cnt: OpenCvMat; area: number }[] = [];
    for (let i = 0; i < contours.size(); i++) {
      const cnt = contours.get(i);
      const area = cv.contourArea(cnt, false);
      if (area >= minArea && area <= maxArea) {
        candidates.push({ cnt, area });
      } else {
        cnt.delete();
      }
    }
    candidates.sort((a, b) => b.area - a.area);

    const clampPts = (pts: Point2D[]): Point2D[] =>
      pts.map((p) => ({
        x: Math.max(0, Math.min(origW, Math.round(p.x / scale))),
        y: Math.max(0, Math.min(origH, Math.round(p.y / scale))),
      }));

    let bestQuad: CornerPoints | null = null;
    for (let i = 0; i < Math.min(candidates.length, 6) && !bestQuad; i++) {
      const cnt = candidates[i].cnt;
      const peri = cv.arcLength(cnt, true);
      for (const epsFactor of [0.02, 0.03, 0.04, 0.05]) {
        const approx = new cv.Mat();
        cv.approxPolyDP(cnt, approx, epsFactor * peri, true);
        if (approx.rows === 4 && cv.isContourConvex(approx)) {
          const pts: Point2D[] = [];
          for (let j = 0; j < 4; j++) {
            pts.push({
              x: approx.data32S[j * 2],
              y: approx.data32S[j * 2 + 1],
            });
          }
          approx.delete();
          bestQuad = sortCornerPoints(clampPts(pts));
          break;
        }
        approx.delete();
      }
    }

    if (!bestQuad && candidates.length > 0 && cv.RotatedRect?.points) {
      const rect = cv.minAreaRect(candidates[0].cnt);
      const vertices = cv.RotatedRect.points(rect);
      if (vertices && vertices.length === 4) {
        bestQuad = sortCornerPoints(clampPts(vertices));
      }
    }

    candidates.forEach((c) => c.cnt.delete());
    return bestQuad;
  } finally {
    contours.delete();
    hierarchy.delete();
  }
}

export function detectCornersWithOpenCV(workCanvas: HTMLCanvasElement, scale: number, origW: number, origH: number): CornerPoints | null {
  if (typeof cv === "undefined") return null;
  let src: OpenCvMat | null = null,
    gray: OpenCvMat | null = null,
    blurred: OpenCvMat | null = null,
    thresh: OpenCvMat | null = null,
    edges: OpenCvMat | null = null,
    closeKernel: OpenCvMat | null = null,
    dilateKernel: OpenCvMat | null = null;
  try {
    src = cv.imread(workCanvas);
    gray = new cv.Mat();
    blurred = new cv.Mat();
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

    thresh = new cv.Mat();
    cv.threshold(blurred, thresh, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    closeKernel = cv.Mat.ones(5, 5, cv.CV_8U);
    cv.morphologyEx(thresh, thresh, cv.MORPH_CLOSE, closeKernel);

    const fromOtsu = findQuadInBinaryMat(thresh, scale, origW, origH);
    if (fromOtsu) return fromOtsu;

    edges = new cv.Mat();
    cv.Canny(blurred, edges, 50, 150);
    dilateKernel = cv.Mat.ones(3, 3, cv.CV_8U);
    cv.dilate(edges, edges, dilateKernel);

    return findQuadInBinaryMat(edges, scale, origW, origH);
  } catch (err) {
    console.warn("OpenCV corner detection failed:", err);
    return null;
  } finally {
    src?.delete();
    gray?.delete();
    blurred?.delete();
    thresh?.delete();
    edges?.delete();
    closeKernel?.delete();
    dilateKernel?.delete();
  }
}

export function detectCornersFallback(workCanvas: HTMLCanvasElement, scale: number, origW: number, origH: number): CornerPoints | null {
  const w = workCanvas.width;
  const h = workCanvas.height;
  const ctx = workCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const { data } = ctx.getImageData(0, 0, w, h);

  const lumaAt = (x: number, y: number): number => {
    const idx = (y * w + x) * 4;
    return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  };

  let borderSum = 0, borderCount = 0;
  const step = Math.max(1, Math.floor(Math.min(w, h) / 60));
  for (let x = 0; x < w; x += step) {
    borderSum += lumaAt(x, 2) + lumaAt(x, Math.max(0, h - 3));
    borderCount += 2;
  }
  for (let y = 0; y < h; y += step) {
    borderSum += lumaAt(2, y) + lumaAt(Math.max(0, w - 3), y);
    borderCount += 2;
  }
  const bgLuma = borderSum / Math.max(1, borderCount);

  let centerSum = 0, centerCount = 0;
  const x0 = Math.floor(w * 0.3), x1 = Math.ceil(w * 0.7);
  const y0 = Math.floor(h * 0.3), y1 = Math.ceil(h * 0.7);
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      centerSum += lumaAt(x, y);
      centerCount++;
    }
  }
  const centerLuma = centerSum / Math.max(1, centerCount);
  if (centerLuma - bgLuma < 22) return null;

  const threshold = bgLuma + (centerLuma - bgLuma) * 0.45;
  let tl: Point2D | null = null,
    tr: Point2D | null = null,
    br: Point2D | null = null,
    bl: Point2D | null = null;
  let minSum = Infinity,
    maxSum = -Infinity,
    minDiff = Infinity,
    maxDiff = -Infinity;
  let fgCount = 0;

  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (lumaAt(x, y) < threshold) continue;
      fgCount++;
      const sum = x + y;
      const diff = x - y;
      if (sum < minSum) {
        minSum = sum;
        tl = { x, y };
      }
      if (sum > maxSum) {
        maxSum = sum;
        br = { x, y };
      }
      if (diff > maxDiff) {
        maxDiff = diff;
        tr = { x, y };
      }
      if (diff < minDiff) {
        minDiff = diff;
        bl = { x, y };
      }
    }
  }

  const sampledTotal = Math.ceil(w / 2) * Math.ceil(h / 2);
  const ratio = fgCount / Math.max(1, sampledTotal);
  if (!tl || !tr || !br || !bl || ratio < 0.12 || ratio > 0.97) return null;

  return sortCornerPoints(
    [tl, tr, br, bl].map((p) => ({
      x: Math.max(0, Math.min(origW, Math.round(p.x / scale))),
      y: Math.max(0, Math.min(origH, Math.round(p.y / scale))),
    })),
  );
}

/** Erkennt automatisch die Dokument-Ecken auf einem Quell-Canvas (OpenCV mit Fallback). */
export function detectDocumentCorners(sourceCanvas: HTMLCanvasElement): CornerPoints {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;

  const maxDim = 480;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const workCanvas = document.createElement("canvas");
  workCanvas.width = Math.max(1, Math.round(w * scale));
  workCanvas.height = Math.max(1, Math.round(h * scale));
  const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
  workCtx?.drawImage(sourceCanvas, 0, 0, workCanvas.width, workCanvas.height);

  let corners: CornerPoints | null = null;
  if (typeof cv !== "undefined" && cv.Mat) {
    corners = detectCornersWithOpenCV(workCanvas, scale, w, h);
  }
  if (!corners) {
    corners = detectCornersFallback(workCanvas, scale, w, h);
  }

  if (corners) {
    corners = sanitizeAutoCorners(corners, w, h);
  }

  if (!corners) {
    return {
      topLeft: { x: Math.round(w * 0.05), y: Math.round(h * 0.05) },
      topRight: { x: Math.round(w * 0.95), y: Math.round(h * 0.05) },
      bottomRight: { x: Math.round(w * 0.95), y: Math.round(h * 0.95) },
      bottomLeft: { x: Math.round(w * 0.05), y: Math.round(h * 0.95) },
    };
  }
  return corners;
}
