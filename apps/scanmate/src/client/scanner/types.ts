/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { CornerKey, CornerPoints, Point2D } from "../types.ts";

export interface OpenCvMat {
  rows: number;
  cols: number;
  data32S: Int32Array;
  delete(): void;
}

export interface OpenCvMatVector {
  size(): number;
  get(idx: number): OpenCvMat;
  delete(): void;
}

export interface OpenCvGlobal {
  Mat: {
    new (): OpenCvMat;
    ones(rows: number, cols: number, type: number): OpenCvMat;
  };
  MatVector: new () => OpenCvMatVector;
  Size: new (w: number, h: number) => unknown;
  Scalar: new (v0: number, v1: number, v2: number, v3: number) => unknown;
  RotatedRect?: { points(rect: unknown): Point2D[] };
  COLOR_RGBA2GRAY: number;
  THRESH_BINARY: number;
  THRESH_OTSU: number;
  MORPH_CLOSE: number;
  RETR_EXTERNAL: number;
  CHAIN_APPROX_SIMPLE: number;
  CV_8U: number;
  CV_32FC2: number;
  INTER_LINEAR: number;
  BORDER_CONSTANT: number;
  onRuntimeInitialized?: () => void;
  imread(canvas: HTMLCanvasElement): OpenCvMat;
  imshow(canvas: HTMLCanvasElement, mat: OpenCvMat): void;
  cvtColor(src: OpenCvMat, dst: OpenCvMat, code: number): void;
  GaussianBlur(src: OpenCvMat, dst: OpenCvMat, ksize: unknown, sigmaX: number): void;
  threshold(src: OpenCvMat, dst: OpenCvMat, thresh: number, maxval: number, type: number): void;
  morphologyEx(src: OpenCvMat, dst: OpenCvMat, op: number, kernel: OpenCvMat): void;
  Canny(src: OpenCvMat, dst: OpenCvMat, t1: number, t2: number): void;
  dilate(src: OpenCvMat, dst: OpenCvMat, kernel: OpenCvMat): void;
  findContours(img: OpenCvMat, contours: OpenCvMatVector, hierarchy: OpenCvMat, mode: number, method: number): void;
  contourArea(contour: OpenCvMat, oriented: boolean): number;
  arcLength(curve: OpenCvMat, closed: boolean): number;
  approxPolyDP(curve: OpenCvMat, approxCurve: OpenCvMat, epsilon: number, closed: boolean): void;
  isContourConvex(contour: OpenCvMat): boolean;
  minAreaRect(points: OpenCvMat): unknown;
  matFromArray(rows: number, cols: number, type: number, array: number[]): OpenCvMat;
  getPerspectiveTransform(src: OpenCvMat, dst: OpenCvMat): OpenCvMat;
  warpPerspective(
    src: OpenCvMat,
    dst: OpenCvMat,
    M: OpenCvMat,
    dsize: unknown,
    flags: number,
    borderMode: number,
    borderValue: unknown,
  ): void;
}

declare const cv: OpenCvGlobal | undefined;
declare const jscanify: (new () => Record<string, unknown>) | undefined;

export interface ScannerRefs {
  videoEl?: HTMLVideoElement;
  cropCanvas?: HTMLCanvasElement;
  previewCanvas?: HTMLCanvasElement;
}

export interface DocumentScannerStore {
  $refs: ScannerRefs;
  basePath: string;
  open: boolean;
  pageIndex: number;
  mode: "camera" | "crop";
  cropSubMode: "crop" | "preview";
  filterMode: "bw" | "grayscale" | "color";
  videoStream: MediaStream | null;
  facingMode: "environment" | "user";
  hasCamera: boolean;
  capturedImageSrc: string | null;
  sourceCanvas: HTMLCanvasElement | null;
  scanner: Record<string, unknown> | null;
  corners: CornerPoints | null;
  activeCorner: CornerKey | null;
  _rafId: number | null;

  init(): void;
  isOpenCvReady(): boolean;
  getScanner(): Record<string, unknown> | null;
  setCropSubMode(mode: "crop" | "preview"): void;
  setFilterMode(mode: "bw" | "grayscale" | "color"): void;
  startCamera(): Promise<void>;
  switchCamera(): void;
  stopCamera(): void;
  close(): void;
  createClampedCanvas(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement, maxDim?: number): HTMLCanvasElement;
  capturePhoto(): void;
  handleFileUpload(event: Event): void;
  setupCropCanvas(): void;
  detectCorners(sourceCanvas: HTMLCanvasElement): void;
  autoCrop(): void;
  redrawCropCanvas(): void;
  updatePreview(): void;
  onPointerDown(e: PointerEvent): void;
  onPointerMove(e: PointerEvent): void;
  onPointerUp(): void;
  rotate(degree: number): void;
  resetCrop(): void;
  extractPaperPerspective(
    sourceCanvas: HTMLCanvasElement,
    targetWidth: number,
    targetHeight: number,
    corners: CornerPoints,
  ): HTMLCanvasElement;
  applyReceiptFilter(canvas: HTMLCanvasElement, mode?: "bw" | "grayscale" | "color"): HTMLCanvasElement;
  commitCurrentPage(): boolean;
  acceptAndNextPage(): void;
  acceptReceipt(): void;
}
