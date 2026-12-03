/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { CornerKey, CornerPoints, Point2D, ScanAlpineInstance, ScanAlpineMagics } from "./types.ts";

interface OpenCvMat {
  rows: number;
  cols: number;
  data32S: Int32Array;
  delete(): void;
}

interface OpenCvMatVector {
  size(): number;
  get(idx: number): OpenCvMat;
  delete(): void;
}

interface OpenCvGlobal {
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

interface ScannerRefs {
  videoEl?: HTMLVideoElement;
  cropCanvas?: HTMLCanvasElement;
  previewCanvas?: HTMLCanvasElement;
}

interface DocumentScannerStore {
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
  sortCornerPoints(pts: Point2D[]): CornerPoints | null;
  detectCorners(sourceCanvas: HTMLCanvasElement): void;
  sanitizeAutoCorners(corners: CornerPoints, w: number, h: number): CornerPoints | null;
  findQuadInBinaryMat(binaryMat: OpenCvMat, scale: number, origW: number, origH: number): CornerPoints | null;
  detectCornersWithOpenCV(workCanvas: HTMLCanvasElement, scale: number, origW: number, origH: number): CornerPoints | null;
  detectCornersFallback(workCanvas: HTMLCanvasElement, scale: number, origW: number, origH: number): CornerPoints | null;
  autoCrop(): void;
  redrawCropCanvas(): void;
  drawCornerLoupe(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    srcPoint: Point2D,
    scaleX: number,
    scaleY: number,
  ): void;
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

export function registerDocumentScanner(Alpine: ScanAlpineInstance): void {
  Alpine.data("documentScanner", (basePathArg: unknown = "") => {
    const basePath = typeof basePathArg === "string" ? basePathArg : "";
    const store: DocumentScannerStore & ThisType<DocumentScannerStore & ScanAlpineMagics> = {
      $refs: {},
      basePath,
      open: false,
      pageIndex: -1,
      mode: "camera",
      cropSubMode: "crop",
      filterMode: "grayscale",
      videoStream: null,
      facingMode: "environment",
      hasCamera: true,
      capturedImageSrc: null,
      sourceCanvas: null,
      scanner: null,
      corners: null,
      activeCorner: null,
      _rafId: null,

      init() {
        globalThis.addEventListener("open-scan-editor", (rawEvent: Event) => {
          const e = rawEvent as CustomEvent<{ pageIndex: number; existingImage?: string | null }>;
          this.pageIndex = e.detail.pageIndex;
          this.open = true;
          this.cropSubMode = "crop";
          this.filterMode = "grayscale";

          if (e.detail.existingImage) {
            this.stopCamera();
            this.capturedImageSrc = e.detail.existingImage;
            this.mode = "crop";
            this.$nextTick(() => {
              const img = new Image();
              img.onload = () => {
                this.sourceCanvas = this.createClampedCanvas(img, 1920);
                this.setupCropCanvas();
                this.detectCorners(this.sourceCanvas);
              };
              if (this.capturedImageSrc) img.src = this.capturedImageSrc;
            });
          } else {
            this.capturedImageSrc = null;
            this.sourceCanvas = null;
            this.mode = "camera";
            this.$nextTick(() => void this.startCamera());
          }
        });

        if (typeof jscanify !== "undefined") {
          this.scanner = new jscanify();
        }

        if (typeof cv !== "undefined" && !cv.Mat) {
          const prevOnRuntime = cv.onRuntimeInitialized;
          cv.onRuntimeInitialized = () => {
            if (typeof prevOnRuntime === "function") prevOnRuntime();
            if (this.mode === "crop" && this.sourceCanvas) {
              this.setupCropCanvas();
              this.detectCorners(this.sourceCanvas);
            }
          };
        }
      },

      isOpenCvReady(): boolean {
        return typeof cv !== "undefined" && typeof cv.Mat === "function";
      },

      getScanner() {
        if (!this.scanner && typeof jscanify !== "undefined") {
          this.scanner = new jscanify();
        }
        return this.scanner;
      },

      setCropSubMode(mode: "crop" | "preview") {
        this.cropSubMode = mode;
        if (mode === "preview") {
          this.$nextTick(() => this.updatePreview());
        } else {
          this.$nextTick(() => this.redrawCropCanvas());
        }
      },

      setFilterMode(mode: "bw" | "grayscale" | "color") {
        this.filterMode = mode;
        this.redrawCropCanvas();
        if (this.cropSubMode === "preview" || this.$refs.previewCanvas) {
          this.updatePreview();
        }
      },

      async startCamera() {
        this.stopCamera();
        try {
          const constraints: MediaStreamConstraints = {
            video: {
              facingMode: { ideal: this.facingMode },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
          };
          this.videoStream = await navigator.mediaDevices.getUserMedia(constraints);
          const videoEl = this.$refs.videoEl;
          if (videoEl) {
            videoEl.srcObject = this.videoStream;
            await videoEl.play();
          }
          this.hasCamera = true;
        } catch (err) {
          console.warn("Kamera konnte nicht gestartet werden:", err);
          this.hasCamera = false;
        }
      },

      switchCamera() {
        this.facingMode = this.facingMode === "environment" ? "user" : "environment";
        void this.startCamera();
      },

      stopCamera() {
        if (this.videoStream) {
          this.videoStream.getTracks().forEach((track) => track.stop());
          this.videoStream = null;
        }
      },

      close() {
        this.stopCamera();
        this.open = false;
        this.capturedImageSrc = null;
        this.sourceCanvas = null;
      },

      createClampedCanvas(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement, maxDim = 1920): HTMLCanvasElement {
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
      },

      capturePhoto() {
        const videoEl = this.$refs.videoEl;
        if (!videoEl) return;

        const canvas = this.createClampedCanvas(videoEl, 1920);
        this.sourceCanvas = canvas;
        this.capturedImageSrc = canvas.toDataURL("image/jpeg", 0.92);
        this.stopCamera();
        this.mode = "crop";
        this.cropSubMode = "crop";
        this.$nextTick(() => {
          this.setupCropCanvas();
          this.detectCorners(canvas);
        });
      },

      handleFileUpload(event: Event) {
        const target = event.target as HTMLInputElement | null;
        const file = target?.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
          const src = e.target?.result;
          if (typeof src !== "string") return;
          this.stopCamera();
          this.mode = "crop";
          this.cropSubMode = "crop";
          const img = new Image();
          img.onload = () => {
            const canvas = this.createClampedCanvas(img, 1920);
            this.sourceCanvas = canvas;
            this.capturedImageSrc = canvas.toDataURL("image/jpeg", 0.92);
            this.$nextTick(() => {
              this.setupCropCanvas();
              this.detectCorners(canvas);
            });
          };
          img.src = src;
        };
        reader.readAsDataURL(file);
      },

      setupCropCanvas() {
        const canvas = this.$refs.cropCanvas;
        if (!canvas || !this.sourceCanvas) return;

        const maxDim = 1280;
        const srcW = this.sourceCanvas.width;
        const srcH = this.sourceCanvas.height;
        const displayScale = Math.min(1, maxDim / Math.max(srcW, srcH));

        canvas.width = Math.round(srcW * displayScale);
        canvas.height = Math.round(srcH * displayScale);
        this.redrawCropCanvas();
      },

      sortCornerPoints(pts: Point2D[]): CornerPoints | null {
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
      },

      detectCorners(sourceCanvas: HTMLCanvasElement) {
        if (!sourceCanvas) return;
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
          corners = this.detectCornersWithOpenCV(workCanvas, scale, w, h);
        }
        if (!corners) {
          corners = this.detectCornersFallback(workCanvas, scale, w, h);
        }

        if (corners) {
          corners = this.sanitizeAutoCorners(corners, w, h);
        }

        if (!corners) {
          corners = {
            topLeft: { x: Math.round(w * 0.05), y: Math.round(h * 0.05) },
            topRight: { x: Math.round(w * 0.95), y: Math.round(h * 0.05) },
            bottomRight: { x: Math.round(w * 0.95), y: Math.round(h * 0.95) },
            bottomLeft: { x: Math.round(w * 0.05), y: Math.round(h * 0.95) },
          };
        }

        this.corners = corners;
        this.redrawCropCanvas();
        if (this.cropSubMode === "preview") {
          this.updatePreview();
        }
      },

      sanitizeAutoCorners(corners: CornerPoints, w: number, h: number): CornerPoints | null {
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
      },

      findQuadInBinaryMat(binaryMat: OpenCvMat, scale: number, origW: number, origH: number): CornerPoints | null {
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
                bestQuad = this.sortCornerPoints(clampPts(pts));
                break;
              }
              approx.delete();
            }
          }

          if (!bestQuad && candidates.length > 0 && cv.RotatedRect?.points) {
            const rect = cv.minAreaRect(candidates[0].cnt);
            const vertices = cv.RotatedRect.points(rect);
            if (vertices && vertices.length === 4) {
              bestQuad = this.sortCornerPoints(clampPts(vertices));
            }
          }

          candidates.forEach((c) => c.cnt.delete());
          return bestQuad;
        } finally {
          contours.delete();
          hierarchy.delete();
        }
      },

      detectCornersWithOpenCV(workCanvas: HTMLCanvasElement, scale: number, origW: number, origH: number): CornerPoints | null {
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

          const fromOtsu = this.findQuadInBinaryMat(thresh, scale, origW, origH);
          if (fromOtsu) return fromOtsu;

          edges = new cv.Mat();
          cv.Canny(blurred, edges, 50, 150);
          dilateKernel = cv.Mat.ones(3, 3, cv.CV_8U);
          cv.dilate(edges, edges, dilateKernel);

          return this.findQuadInBinaryMat(edges, scale, origW, origH);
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
      },

      detectCornersFallback(workCanvas: HTMLCanvasElement, scale: number, origW: number, origH: number): CornerPoints | null {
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

        return this.sortCornerPoints(
          [tl, tr, br, bl].map((p) => ({
            x: Math.max(0, Math.min(origW, Math.round(p.x / scale))),
            y: Math.max(0, Math.min(origH, Math.round(p.y / scale))),
          })),
        );
      },

      autoCrop() {
        if (!this.sourceCanvas) return;
        this.detectCorners(this.sourceCanvas);
      },

      redrawCropCanvas() {
        const canvas = this.$refs.cropCanvas;
        if (!canvas || !this.sourceCanvas || !this.corners) return;

        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        const scaleX = canvas.width / this.sourceCanvas.width;
        const scaleY = canvas.height / this.sourceCanvas.height;

        if (this.filterMode === "bw") {
          ctx.filter = "grayscale(100%) contrast(165%) brightness(105%)";
        } else if (this.filterMode === "grayscale") {
          ctx.filter = "grayscale(100%) contrast(120%)";
        } else {
          ctx.filter = "none";
        }

        ctx.drawImage(this.sourceCanvas, 0, 0, canvas.width, canvas.height);
        ctx.filter = "none";

        const { topLeft, topRight, bottomRight, bottomLeft } = this.corners;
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
          const isActive = this.activeCorner === key;
          ctx.beginPath();
          ctx.arc(point.x, point.y, handleRadius, 0, Math.PI * 2);
          ctx.fillStyle = isActive ? "#2563eb" : "#ffffff";
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = "#3b82f6";
          ctx.stroke();
        });

        if (this.activeCorner && this.corners[this.activeCorner]) {
          this.drawCornerLoupe(ctx, canvas, this.corners[this.activeCorner], scaleX, scaleY);
        }
      },

      drawCornerLoupe(
        ctx: CanvasRenderingContext2D,
        canvas: HTMLCanvasElement,
        srcPoint: Point2D,
        scaleX: number,
        scaleY: number,
      ) {
        if (!this.sourceCanvas) return;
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
          this.sourceCanvas,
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
      },

      updatePreview() {
        if (!this.sourceCanvas || !this.corners) return;
        const canvas = this.$refs.previewCanvas;
        if (!canvas) return;

        const { topLeft, topRight, bottomLeft, bottomRight } = this.corners;
        const topWidth = Math.hypot(topRight.x - topLeft.x, topRight.y - topLeft.y);
        const bottomWidth = Math.hypot(bottomRight.x - bottomLeft.x, bottomRight.y - bottomLeft.y);
        const leftHeight = Math.hypot(bottomLeft.x - topLeft.x, bottomLeft.y - topLeft.y);
        const rightHeight = Math.hypot(bottomRight.x - topRight.x, bottomRight.y - topRight.y);

        let targetWidth = Math.round(Math.max(topWidth, bottomWidth));
        let targetHeight = Math.round(Math.max(leftHeight, rightHeight));

        const maxDim = 1200;
        if (targetWidth > maxDim || targetHeight > maxDim) {
          const scale = maxDim / Math.max(targetWidth, targetHeight);
          targetWidth = Math.round(targetWidth * scale);
          targetHeight = Math.round(targetHeight * scale);
        }

        const extracted = this.extractPaperPerspective(this.sourceCanvas, targetWidth, targetHeight, this.corners);
        const filtered = this.applyReceiptFilter(extracted || this.sourceCanvas, this.filterMode);
        canvas.width = filtered.width;
        canvas.height = filtered.height;
        const pCtx = canvas.getContext("2d");
        pCtx?.drawImage(filtered, 0, 0);
      },

      onPointerDown(e: PointerEvent) {
        if (!this.corners || !this.$refs.cropCanvas || !this.sourceCanvas) return;
        const canvas = this.$refs.cropCanvas;
        const rect = canvas.getBoundingClientRect();
        const clientX = e.clientX;
        const clientY = e.clientY;

        const scaleX = canvas.width / this.sourceCanvas.width;
        const scaleY = canvas.height / this.sourceCanvas.height;
        const canvasToCssX = rect.width / canvas.width;
        const canvasToCssY = rect.height / canvas.height;

        let closest: CornerKey | null = null;
        let minDist = 48;

        (Object.entries(this.corners) as [CornerKey, Point2D][]).forEach(([key, pt]) => {
          const cornerCssX = rect.left + pt.x * scaleX * canvasToCssX;
          const cornerCssY = rect.top + pt.y * scaleY * canvasToCssY;
          const dist = Math.hypot(cornerCssX - clientX, cornerCssY - clientY);
          if (dist < minDist) {
            minDist = dist;
            closest = key;
          }
        });

        if (closest) {
          this.activeCorner = closest;
          this.redrawCropCanvas();
        }
      },

      onPointerMove(e: PointerEvent) {
        if (!this.activeCorner || !this.corners || !this.$refs.cropCanvas || !this.sourceCanvas) {
          return;
        }
        if (e.cancelable) e.preventDefault();

        const canvas = this.$refs.cropCanvas;
        const rect = canvas.getBoundingClientRect();
        const clientX = e.clientX;
        const clientY = e.clientY;

        const scaleX = canvas.width / this.sourceCanvas.width;
        const scaleY = canvas.height / this.sourceCanvas.height;
        const canvasToCssX = rect.width / canvas.width;
        const canvasToCssY = rect.height / canvas.height;

        const srcX = (clientX - rect.left) / (scaleX * canvasToCssX);
        const srcY = (clientY - rect.top) / (scaleY * canvasToCssY);

        const w = this.sourceCanvas.width;
        const h = this.sourceCanvas.height;

        this.corners[this.activeCorner] = {
          x: Math.max(0, Math.min(w, Math.round(srcX))),
          y: Math.max(0, Math.min(h, Math.round(srcY))),
        };

        if (!this._rafId) {
          this._rafId = requestAnimationFrame(() => {
            this._rafId = null;
            this.redrawCropCanvas();
          });
        }
      },

      onPointerUp() {
        if (this._rafId) {
          cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
        if (this.activeCorner) {
          this.activeCorner = null;
          this.redrawCropCanvas();
          if (this.$refs.previewCanvas) {
            this.updatePreview();
          }
        }
      },

      rotate(degree: number) {
        if (!this.sourceCanvas) return;
        const oldCanvas = this.sourceCanvas;
        const w = oldCanvas.width;
        const h = oldCanvas.height;

        const newCanvas = document.createElement("canvas");
        newCanvas.width = oldCanvas.height;
        newCanvas.height = oldCanvas.width;
        const ctx = newCanvas.getContext("2d");
        if (!ctx) return;

        ctx.translate(newCanvas.width / 2, newCanvas.height / 2);
        ctx.rotate((degree * Math.PI) / 180);
        ctx.drawImage(oldCanvas, -oldCanvas.width / 2, -oldCanvas.height / 2);

        this.sourceCanvas = newCanvas;
        this.capturedImageSrc = newCanvas.toDataURL("image/jpeg", 0.95);

        if (this.corners) {
          const rotatePoint = (pt: Point2D): Point2D => {
            if (degree === 90) return { x: h - pt.y, y: pt.x };
            if (degree === -90) return { x: pt.y, y: w - pt.x };
            return pt;
          };
          const newPts = [
            rotatePoint(this.corners.topLeft),
            rotatePoint(this.corners.topRight),
            rotatePoint(this.corners.bottomRight),
            rotatePoint(this.corners.bottomLeft),
          ];
          this.corners = this.sortCornerPoints(newPts);
        }

        if (this.cropSubMode === "preview") {
          this.updatePreview();
        } else {
          this.setupCropCanvas();
        }
      },

      resetCrop() {
        if (!this.sourceCanvas) return;
        const w = this.sourceCanvas.width;
        const h = this.sourceCanvas.height;
        this.corners = {
          topLeft: { x: 0, y: 0 },
          topRight: { x: w, y: 0 },
          bottomRight: { x: w, y: h },
          bottomLeft: { x: 0, y: h },
        };
        this.redrawCropCanvas();
        if (this.cropSubMode === "preview") {
          this.updatePreview();
        }
      },

      extractPaperPerspective(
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
      },

      applyReceiptFilter(canvas: HTMLCanvasElement, mode: "bw" | "grayscale" | "color" = "bw"): HTMLCanvasElement {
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
      },

      commitCurrentPage(): boolean {
        if (!this.sourceCanvas || !this.corners) return false;

        const { topLeft, topRight, bottomLeft, bottomRight } = this.corners;
        const topWidth = Math.hypot(topRight.x - topLeft.x, topRight.y - topLeft.y);
        const bottomWidth = Math.hypot(bottomRight.x - bottomLeft.x, bottomRight.y - bottomLeft.y);
        const leftHeight = Math.hypot(bottomLeft.x - topLeft.x, bottomLeft.y - topLeft.y);
        const rightHeight = Math.hypot(bottomRight.x - topRight.x, bottomRight.y - topRight.y);

        let targetWidth = Math.round(Math.max(topWidth, bottomWidth));
        let targetHeight = Math.round(Math.max(leftHeight, rightHeight));

        const maxDim = 1920;
        if (targetWidth > maxDim || targetHeight > maxDim) {
          const scale = maxDim / Math.max(targetWidth, targetHeight);
          targetWidth = Math.round(targetWidth * scale);
          targetHeight = Math.round(targetHeight * scale);
        }

        const extracted = this.extractPaperPerspective(this.sourceCanvas, targetWidth, targetHeight, this.corners);
        const processed = this.applyReceiptFilter(extracted || this.sourceCanvas, this.filterMode);
        const finalDataUrl = processed.toDataURL("image/jpeg", 0.9);

        const appEl = document.querySelector("[x-data*='scanApp']");
        if (appEl) {
          const appData = Alpine.$data(appEl);
          appData?.onPageCaptured?.({
            pageIndex: this.pageIndex,
            dataUrl: finalDataUrl,
          });
        }

        return true;
      },

      acceptAndNextPage() {
        if (!this.commitCurrentPage()) return;
        this.pageIndex = -1;
        this.cropSubMode = "crop";
        this.capturedImageSrc = null;
        this.sourceCanvas = null;
        this.corners = null;
        this.activeCorner = null;
        this.mode = "camera";
        this.$nextTick(() => void this.startCamera());
      },

      acceptReceipt() {
        if (!this.commitCurrentPage()) return;
        this.close();
      },
    };
    return store;
  });
}
