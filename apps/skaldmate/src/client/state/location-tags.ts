/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { CharacterItem, LocationItem, LocationTreeItem, SkaldStore } from "../types.ts";

/** Orts-Baum-, Cast-, Tag- und Inventar-Hilfsmethoden für den Skaldmate-Store. */
export function createLocationAndTagMethods(): ThisType<SkaldStore> {
  return {
    get allSessionLocations(): LocationItem[] {
      const sessionLocs = Array.isArray(this.activeSession?.sessionLocations) ? this.activeSession.sessionLocations : [];
      if (sessionLocs.length === 0) return this.locations;
      const seen = new Set(this.locations.map((l) => l.id));
      return [...this.locations, ...sessionLocs.filter((l) => !seen.has(l.id))];
    },

    get activeLocationName(): string {
      const session = this.activeSession;
      if (!session) return "";
      const loc = this.allSessionLocations.find((l) => l.id === session.locationId);
      return loc ? loc.name : session.locationId;
    },

    get headerTitle(): string {
      if (this.viewMode === "chat" && this.activeSession) {
        return this.activeSession.title;
      }
      if (this.viewMode === "editor") {
        const labels: Record<string, string> = {
          character: "Charakter",
          persona: "Meine Persona",
          location: "Ort",
          gamemaster: "Spielleiter",
          scene: "Szene (Vorlage)",
        };
        return labels[this.editorType] || "Editor";
      }
      return "Skaldmate";
    },

    get activeLocation(): LocationItem | null {
      const session = this.activeSession;
      if (!session) return null;
      return this.allSessionLocations.find((l) => l.id === session.locationId) || null;
    },

    get activePersonaName(): string {
      const personaId = this.activeSession?.personaId;
      if (!personaId) return "Keine / Du";
      const p = this.personas.find((x) => x.id === personaId);
      return p ? p.name : personaId;
    },

    get activeGameMasterName(): string {
      const gmId = this.activeSession?.gameMasterId;
      if (!gmId) return "Standard";
      const g = this.gameMasters.find((x) => x.id === gmId);
      return g ? g.name : gmId;
    },

    openLocationMediaModal(preferredTab?: "map" | "image") {
      const loc = this.activeLocation;
      if (!loc || (!loc.mapFile && !loc.imageFile)) return;
      if (preferredTab === "map" && loc.mapFile) {
        this.locationMediaTab = "map";
      } else if (preferredTab === "image" && loc.imageFile) {
        this.locationMediaTab = "image";
      } else {
        this.locationMediaTab = loc.mapFile ? "map" : "image";
      }
      this.showLocationMediaModal = true;
    },

    closeLocationMediaModal() {
      this.showLocationMediaModal = false;
    },

    get activeCast(): CharacterItem[] {
      if (!this.activeSession) return [];
      const ids = this.activeSession.characterIds || [];
      const globalCast = this.characters.filter((c) => ids.includes(c.id));
      const sessionCast = (this.activeSession.sessionCharacters || []).filter((c) => !c.locationId);
      return [...globalCast, ...sessionCast];
    },

    get activeResidents(): CharacterItem[] {
      if (!this.activeSession) return [];
      const locId = this.activeSession.locationId;
      const loc = this.allSessionLocations.find((l) => l.id === locId);
      const partyIds = new Set(this.activeSession.characterIds || []);
      const residentIds = loc?.residentIds;
      const globalResidents = Array.isArray(residentIds) ? this.characters.filter((c) => residentIds.includes(c.id) && !partyIds.has(c.id)) : [];
      const sessionResidents = (this.activeSession.sessionCharacters || []).filter((c) => c.locationId === locId);
      return [...globalResidents, ...sessionResidents];
    },

    buildLocationTree(list: LocationItem[]): LocationTreeItem[] {
      const byParent = new Map<string, LocationItem[]>();
      const ids = new Set(list.map((l) => l.id));
      for (const l of list) {
        const key = l.parentId && ids.has(l.parentId) ? l.parentId : "";
        let bucket = byParent.get(key);
        if (!bucket) {
          bucket = [];
          byParent.set(key, bucket);
        }
        bucket.push(l);
      }
      const result: LocationTreeItem[] = [];
      const visited = new Set<string>();
      const walk = (parentId: string, depth: number) => {
        for (const item of byParent.get(parentId) || []) {
          if (visited.has(item.id)) continue;
          visited.add(item.id);
          result.push({ ...item, depth });
          walk(item.id, depth + 1);
        }
      };
      walk("", 0);
      return result;
    },

    get locationTree(): LocationTreeItem[] {
      return this.buildLocationTree(this.locations);
    },

    get sessionLocationTree(): LocationTreeItem[] {
      return this.buildLocationTree(this.allSessionLocations);
    },

    get availableCharacterTags(): { tag: string; count: number }[] {
      const counts = new Map<string, number>();
      for (const c of this.characters) {
        if (!Array.isArray(c.tags)) continue;
        for (const raw of c.tags) {
          const tag = String(raw || "").trim();
          if (!tag) continue;
          counts.set(tag, (counts.get(tag) || 0) + 1);
        }
      }
      return Array.from(counts.entries())
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => a.tag.localeCompare(b.tag));
    },

    get filteredCharacters(): CharacterItem[] {
      if (!this.selectedCharTag) return this.characters;
      return this.characters.filter((c) => Array.isArray(c.tags) && c.tags.includes(this.selectedCharTag));
    },

    get suggestedCharTags(): { tag: string; count: number }[] {
      const current = new Set(Array.isArray(this.charForm.tags) ? this.charForm.tags : []);
      return this.availableCharacterTags.filter((item) => !current.has(item.tag));
    },

    isNsfwCharTag(tag: string): boolean {
      return String(tag || "").trim().toLowerCase() === "nsfw";
    },

    toggleCharTagFilter(tag: string) {
      this.selectedCharTag = this.selectedCharTag === tag ? "" : tag;
    },

    clearCharTagFilter() {
      this.selectedCharTag = "";
    },

    addCharTag(rawTag: string) {
      const parts = String(rawTag || "").split(",").map((s) => s.trim()).filter(Boolean);
      if (parts.length === 0) return;
      const current = Array.isArray(this.charForm.tags) ? [...this.charForm.tags] : [];
      for (const tag of parts) {
        if (!current.includes(tag)) current.push(tag);
      }
      this.charForm.tags = current;
    },

    addCharTagFromInput() {
      this.addCharTag(this.charTagInput);
      this.charTagInput = "";
    },

    handleCharTagKeydown(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === ",") {
        event.preventDefault();
        this.addCharTagFromInput();
      }
    },

    removeCharTag(tag: string) {
      const current = Array.isArray(this.charForm.tags) ? this.charForm.tags : [];
      this.charForm.tags = current.filter((t) => t !== tag);
    },

    mergeInventoryItems(existing: string[] | undefined, rawInput: string): string[] {
      const parts = String(rawInput || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 0) return Array.isArray(existing) ? existing : [];
      const next = Array.isArray(existing) ? [...existing] : [];
      for (const item of parts) {
        if (!next.some((x) => x.toLowerCase() === item.toLowerCase())) {
          next.push(item);
        }
      }
      return next;
    },

    addCharInventoryFromInput() {
      this.charForm.inventory = this.mergeInventoryItems(this.charForm.inventory, this.charInventoryInput);
      this.charInventoryInput = "";
    },

    handleCharInventoryKeydown(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === ",") {
        event.preventDefault();
        this.addCharInventoryFromInput();
      }
    },

    removeCharInventory(item: string) {
      const current = Array.isArray(this.charForm.inventory) ? this.charForm.inventory : [];
      this.charForm.inventory = current.filter((x) => x !== item);
    },

    addSceneInventoryFromInput() {
      this.sceneForm.inventory = this.mergeInventoryItems(this.sceneForm.inventory, this.sceneInventoryInput);
      this.sceneInventoryInput = "";
    },

    handleSceneInventoryKeydown(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === ",") {
        event.preventDefault();
        this.addSceneInventoryFromInput();
      }
    },

    removeSceneInventory(item: string) {
      const current = Array.isArray(this.sceneForm.inventory) ? this.sceneForm.inventory : [];
      this.sceneForm.inventory = current.filter((x) => x !== item);
    },
  };
}
