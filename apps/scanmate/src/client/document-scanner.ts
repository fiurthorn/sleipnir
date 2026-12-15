/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { CornerKey, CornerPoints, Point2D, ScanAlpineInstance, ScanAlpineMagics } from "./types.ts";
import {
  applyReceiptFilter as applyFilterHelper,
  createClampedCanvas as createClampedCanvasHelper,
  extractPaperPerspective as extractPaperPerspectiveHelper,
  renderCropOverlay,
} from "./scanner/canvas-processing.ts";
import { detectDocumentCorners, sortCornerPoints } from "./scanner/corner-detection.ts";
import type { DocumentScannerStore, OpenCvGlobal } from "./scanner/types.ts";

declare const cv: OpenCvGlobal | undefined;
declare const jscanify: (new () => Record<string, unknown>) | undefined;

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
        return createClampedCanvasHelper(source, maxDim);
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

      detectCorners(sourceCanvas: HTMLCanvasElement) {
        if (!sourceCanvas) return;
        this.corners = detectDocumentCorners(sourceCanvas);
        this.redrawCropCanvas();
        if (this.cropSubMode === "preview") {
          this.updatePreview();
        }
      },

      autoCrop() {
        if (!this.sourceCanvas) return;
        this.detectCorners(this.sourceCanvas);
      },

      redrawCropCanvas() {
        const canvas = this.$refs.cropCanvas;
        if (!canvas || !this.sourceCanvas || !this.corners) return;
        renderCropOverlay({
          canvas,
          sourceCanvas: this.sourceCanvas,
          corners: this.corners,
          filterMode: this.filterMode,
          activeCorner: this.activeCorner,
        });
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
          this.corners = sortCornerPoints(newPts);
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
        return extractPaperPerspectiveHelper(sourceCanvas, targetWidth, targetHeight, corners);
      },

      applyReceiptFilter(canvas: HTMLCanvasElement, mode: "bw" | "grayscale" | "color" = "bw"): HTMLCanvasElement {
        return applyFilterHelper(canvas, mode);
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
