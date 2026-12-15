/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { reportEvent } from "@sleipnir/core";
import {
  deleteAssetFile,
  listAssetFiles,
  listCharacters,
  listGameMasters,
  listLocations,
  listPersonas,
  listScenes,
  listSessions,
} from "./storage.ts";

export interface ConsistencyIssue {
  kind: "missing_ref" | "location_cycle" | "missing_asset";
  entityType: "scene" | "session" | "location" | "character" | "persona";
  entityId: string;
  entityName: string;
  field: string;
  targetIdOrFile: string;
  message: string;
}

export interface ConsistencyReport {
  checkedAt: string;
  ok: boolean;
  summary: {
    scenes: number;
    sessions: number;
    characters: number;
    personas: number;
    locations: number;
    gameMasters: number;
    assetFiles: number;
    issueCount: number;
    orphanedAssetCount: number;
  };
  issues: ConsistencyIssue[];
  orphanedAssets: string[];
}

function hasLocationCycle(locationId: string, parentById: Map<string, string | undefined>): boolean {
  const visited = new Set<string>();
  let current: string | undefined = locationId;
  while (current) {
    if (visited.has(current)) return true;
    visited.add(current);
    current = parentById.get(current);
  }
  return false;
}

/**
 * Prüft alle Beziehungen zwischen Szenen, Chats (Sessions), Charakteren,
 * Personas, Orten, Spielleitern und Asset-Dateien auf lose Enden.
 */
export async function runSkaldConsistencyCheck(options?: { notifyEventmate?: boolean }): Promise<ConsistencyReport> {
  const [personas, characters, locations, gameMasters, scenes, sessions, assetFiles] = await Promise.all([
    listPersonas(),
    listCharacters(),
    listLocations(),
    listGameMasters(),
    listScenes(),
    listSessions(),
    listAssetFiles(),
  ]);

  const personaIds = new Set(personas.map((p) => p.id));
  const characterIds = new Set(characters.map((c) => c.id));
  const locationIds = new Set(locations.map((l) => l.id));
  const gmIds = new Set(gameMasters.map((g) => g.id));
  const assetSet = new Set(assetFiles);
  const referencedAssets = new Set<string>();
  const issues: ConsistencyIssue[] = [];

  const checkAsset = (
    entityType: ConsistencyIssue["entityType"],
    entityId: string,
    entityName: string,
    field: string,
    fileName?: string,
  ) => {
    if (!fileName) return;
    referencedAssets.add(fileName);
    if (!assetSet.has(fileName)) {
      issues.push({
        kind: "missing_asset",
        entityType,
        entityId,
        entityName,
        field,
        targetIdOrFile: fileName,
        message: `${entityType} '${entityName}' verweist auf fehlendes Asset '${fileName}'.`,
      });
    }
  };

  for (const p of personas) {
    checkAsset("persona", p.id, p.name, "portraitFile", p.portraitFile);
    for (const entry of p.gallery ?? []) {
      checkAsset("persona", p.id, p.name, "gallery", entry.fileName);
    }
  }

  for (const c of characters) {
    checkAsset("character", c.id, c.name, "portraitFile", c.portraitFile);
    for (const entry of c.gallery ?? []) {
      checkAsset("character", c.id, c.name, "gallery", entry.fileName);
    }
  }

  const parentById = new Map<string, string | undefined>(locations.map((l) => [l.id, l.parentId]));
  for (const l of locations) {
    checkAsset("location", l.id, l.name, "imageFile", l.imageFile);
    checkAsset("location", l.id, l.name, "mapFile", l.mapFile);
    for (const entry of l.gallery ?? []) {
      checkAsset("location", l.id, l.name, "gallery", entry.fileName);
    }

    if (l.parentId && !locationIds.has(l.parentId)) {
      issues.push({
        kind: "missing_ref",
        entityType: "location",
        entityId: l.id,
        entityName: l.name,
        field: "parentId",
        targetIdOrFile: l.parentId,
        message: `Ort '${l.name}' verweist auf fehlenden Eltern-Ort '${l.parentId}'.`,
      });
    } else if (l.parentId && hasLocationCycle(l.id, parentById)) {
      issues.push({
        kind: "location_cycle",
        entityType: "location",
        entityId: l.id,
        entityName: l.name,
        field: "parentId",
        targetIdOrFile: l.parentId,
        message: `Ort '${l.name}' hat eine zyklische parentId-Verknüpfung.`,
      });
    }

    for (const rid of l.residentIds) {
      if (!characterIds.has(rid)) {
        issues.push({
          kind: "missing_ref",
          entityType: "location",
          entityId: l.id,
          entityName: l.name,
          field: "residentIds",
          targetIdOrFile: rid,
          message: `Ort '${l.name}' listet fehlenden Charakter '${rid}' in residentIds.`,
        });
      }
    }

    for (const cid of l.connectedLocationIds) {
      if (!locationIds.has(cid)) {
        issues.push({
          kind: "missing_ref",
          entityType: "location",
          entityId: l.id,
          entityName: l.name,
          field: "connectedLocationIds",
          targetIdOrFile: cid,
          message: `Ort '${l.name}' verweist auf fehlenden Nachbarort '${cid}'.`,
        });
      }
    }
  }

  for (const sc of scenes) {
    if (!locationIds.has(sc.locationId)) {
      issues.push({
        kind: "missing_ref",
        entityType: "scene",
        entityId: sc.id,
        entityName: sc.title,
        field: "locationId",
        targetIdOrFile: sc.locationId,
        message: `Szene '${sc.title}' verweist auf fehlenden Ort '${sc.locationId}'.`,
      });
    }
    if (sc.personaId && !personaIds.has(sc.personaId)) {
      issues.push({
        kind: "missing_ref",
        entityType: "scene",
        entityId: sc.id,
        entityName: sc.title,
        field: "personaId",
        targetIdOrFile: sc.personaId,
        message: `Szene '${sc.title}' verweist auf fehlende Persona '${sc.personaId}'.`,
      });
    }
    if (!gmIds.has(sc.gameMasterId)) {
      issues.push({
        kind: "missing_ref",
        entityType: "scene",
        entityId: sc.id,
        entityName: sc.title,
        field: "gameMasterId",
        targetIdOrFile: sc.gameMasterId,
        message: `Szene '${sc.title}' verweist auf fehlenden Spielleiter '${sc.gameMasterId}'.`,
      });
    }
    for (const cid of sc.characterIds) {
      if (!characterIds.has(cid)) {
        issues.push({
          kind: "missing_ref",
          entityType: "scene",
          entityId: sc.id,
          entityName: sc.title,
          field: "characterIds",
          targetIdOrFile: cid,
          message: `Szene '${sc.title}' verweist auf fehlenden Charakter '${cid}'.`,
        });
      }
    }
  }

  for (const sess of sessions) {
    const sessLocIds = new Set(sess.sessionLocations.map((l) => l.id));
    const sessCharIds = new Set(sess.sessionCharacters.map((c) => c.id));

    if (!locationIds.has(sess.locationId) && !sessLocIds.has(sess.locationId)) {
      issues.push({
        kind: "missing_ref",
        entityType: "session",
        entityId: sess.id,
        entityName: sess.title,
        field: "locationId",
        targetIdOrFile: sess.locationId,
        message: `Chat '${sess.title}' verweist auf fehlenden Ort '${sess.locationId}'.`,
      });
    }
    if (sess.personaId && !personaIds.has(sess.personaId)) {
      issues.push({
        kind: "missing_ref",
        entityType: "session",
        entityId: sess.id,
        entityName: sess.title,
        field: "personaId",
        targetIdOrFile: sess.personaId,
        message: `Chat '${sess.title}' verweist auf fehlende Persona '${sess.personaId}'.`,
      });
    }
    if (!gmIds.has(sess.gameMasterId)) {
      issues.push({
        kind: "missing_ref",
        entityType: "session",
        entityId: sess.id,
        entityName: sess.title,
        field: "gameMasterId",
        targetIdOrFile: sess.gameMasterId,
        message: `Chat '${sess.title}' verweist auf fehlenden Spielleiter '${sess.gameMasterId}'.`,
      });
    }
    for (const cid of sess.characterIds) {
      if (!characterIds.has(cid) && !sessCharIds.has(cid)) {
        issues.push({
          kind: "missing_ref",
          entityType: "session",
          entityId: sess.id,
          entityName: sess.title,
          field: "characterIds",
          targetIdOrFile: cid,
          message: `Chat '${sess.title}' verweist auf fehlenden Charakter '${cid}'.`,
        });
      }
    }

    for (const sc of sess.sessionCharacters) {
      checkAsset("session", sess.id, sess.title, `sessionCharacters.${sc.id}.portraitFile`, sc.portraitFile);
    }
    for (const sl of sess.sessionLocations) {
      checkAsset("session", sess.id, sess.title, `sessionLocations.${sl.id}.imageFile`, sl.imageFile);
      checkAsset("session", sess.id, sess.title, `sessionLocations.${sl.id}.mapFile`, sl.mapFile);
    }
    for (const msg of sess.messages) {
      checkAsset("session", sess.id, sess.title, `messages.${msg.id}.portraitFile`, msg.portraitFile);
      checkAsset("session", sess.id, sess.title, `messages.${msg.id}.imageFile`, msg.imageFile);
    }
  }

  const orphanedAssets = assetFiles.filter((file) => !referencedAssets.has(file));

  const report: ConsistencyReport = {
    checkedAt: new Date().toISOString(),
    ok: issues.length === 0 && orphanedAssets.length === 0,
    summary: {
      scenes: scenes.length,
      sessions: sessions.length,
      characters: characters.length,
      personas: personas.length,
      locations: locations.length,
      gameMasters: gameMasters.length,
      assetFiles: assetFiles.length,
      issueCount: issues.length,
      orphanedAssetCount: orphanedAssets.length,
    },
    issues,
    orphanedAssets,
  };

  if (options?.notifyEventmate && !report.ok) {
    // Nur technische Zähler melden (strikte Domänen-Trennung, keine Story-/Charakter-Inhalte)
    await reportEvent({
      source: "skaldmate",
      severity: issues.length > 0 ? "warning" : "info",
      category: "consistency",
      title: `Konsistenzcheck: ${issues.length} lose Enden, ${orphanedAssets.length} verwaiste Assets`,
      details:
        `Geprüft: ${scenes.length} Szenen, ${sessions.length} Chats, ${characters.length} Charaktere, ${locations.length} Orte, ${assetFiles.length} Assets.`,
      dedupeKey: "skaldmate-consistency",
      meta: {
        issueCount: issues.length,
        orphanedAssetCount: orphanedAssets.length,
      },
    });
  }

  return report;
}

/** Löscht ausschließlich unreferenzierte (verwaiste) Dateien im Asset-Ordner. */
export async function cleanupOrphanedSkaldAssets(): Promise<{ deleted: string[]; count: number }> {
  const report = await runSkaldConsistencyCheck();
  const deleted: string[] = [];
  for (const fileName of report.orphanedAssets) {
    const ok = await deleteAssetFile(fileName);
    if (ok) {
      deleted.push(fileName);
    }
  }
  return { deleted, count: deleted.length };
}
