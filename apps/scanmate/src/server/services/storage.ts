/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Fassade für den gesamten Dokumenten-, Ordner-, Pending- und Session-Speicher von Scanmate. */
export {
  deleteDocument,
  getDocumentById,
  getDocumentPdfBytes,
  getDocumentPreviewBytes,
  listAllDocuments,
  saveDocument,
  updateDocumentMetadata,
} from "./storage/documents.ts";
export { createFolder, listFolderPaths, renameFolder } from "./storage/folders.ts";
export { initStorage } from "./storage/paths.ts";
export {
  archivePendingScan,
  clearPendingScans,
  deletePendingScan,
  getPendingScan,
  listPendingScans,
  type PendingScan,
  type PendingScanMeta,
  savePendingPdf,
  savePendingScan,
} from "./storage/pending.ts";
export { createScanSession, getScanSession, type ScanSession, searchDocuments, submitScanSession } from "./storage/sessions-search.ts";
