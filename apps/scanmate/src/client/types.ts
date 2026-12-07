/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { AlpineInstance, ThemeStore } from "@sleipnir/client";

export interface ScanModelOption {
  id: string;
  name: string;
  provider?: string;
  providerName?: string;
}

export interface ScanDocument {
  id: string;
  title: string;
  category?: string;
  date?: string;
  createdAt?: string;
  sender?: string;
  recipient?: string;
  totalAmount?: number | null;
  dueDate?: string;
  tags?: string[];
  summary?: string;
  ocrText?: string;
  targetPath?: string;
  fileNamePdf?: string;
  reviewed?: boolean;
  inactive?: boolean;
}

export interface ScanPage {
  id: string;
  dataUrl: string;
  rotation: number;
}

export interface PendingScanItem {
  id: string;
  label?: string;
  pages?: string[];
  createdAt?: string;
}

export interface ScanmateGlobalStore {
  documents: ScanDocument[];
  folders: string[];
  models: ScanModelOption[];
  selectedModel: string;
  isLoading: boolean;
  filterCategory: string;
  filterFolder: string;
  searchQuery: string;
  activeDoc: ScanDocument | null;
}

export interface PersistChain<T> {
  using: (storage: Storage) => { as: (key: string) => T };
  as: (key: string) => T;
}

export interface ScanAlpineInstance extends AlpineInstance {
  $persist: <T>(initial: T) => PersistChain<T>;
  $data: (el: Element) => { onPageCaptured?: (detail: { pageIndex: number; dataUrl: string }) => void } | undefined;
  store(name: "scanmate", value: ScanmateGlobalStore): ScanmateGlobalStore;
  store(name: "scanmate"): ScanmateGlobalStore;
  store(name: "theme"): ThemeStore;
  store(name: string, value: unknown): unknown;
}

export interface ScanAlpineMagics {
  $nextTick: (cb: () => void) => void;
  $watch: <T>(expr: string, cb: (value: T) => void) => void;
}

export interface TreeDirectoryItem {
  treeKey: string;
  type: "directory";
  name: string;
  path: string;
  depth: number;
}

export interface TreeDocItem {
  treeKey: string;
  type: "doc";
  id: string;
  doc: ScanDocument;
  depth: number;
}

export type TreeItem = TreeDirectoryItem | TreeDocItem;

export interface Point2D {
  x: number;
  y: number;
}

export interface CornerPoints {
  topLeft: Point2D;
  topRight: Point2D;
  bottomRight: Point2D;
  bottomLeft: Point2D;
}

export type CornerKey = keyof CornerPoints;
