/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { CharacterItem, DatasetEvent, ImageArchiveEntry, ImageArchiveKind, LocationItem, PersonaItem, SkaldStore } from "../types.ts";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("Datei konnte nicht gelesen werden."));
    reader.readAsDataURL(file);
  });
}

/** Orts-Editor, Karten-Generierung/-Ausarbeitung und Entitäts-Bildarchiv. */
export function createLocationAndImageMethods(): ThisType<SkaldStore> {
  return {
    newLocationForm() {
      this.locationForm = {
        id: "",
        name: "",
        parentId: "",
        residentIds: [],
        connectedLocationIds: [],
        description: "",
        atmosphere: "",
        details: "",
        openingMessage: "",
        defaultSceneState: "",
        imagePrompt: "",
        imageFile: "",
        mapPrompt: "",
        mapFile: "",
        gallery: [],
      };
      this.editorType = "location";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    editLocationItem(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      const l = this.locations.find((x) => x.id === id);
      if (!l) return;
      this.locationForm = {
        id: l.id,
        name: l.name,
        parentId: l.parentId || "",
        residentIds: Array.isArray(l.residentIds) ? [...l.residentIds] : [],
        connectedLocationIds: Array.isArray(l.connectedLocationIds) ? [...l.connectedLocationIds] : [],
        description: l.description || "",
        atmosphere: l.atmosphere || "",
        details: l.details || "",
        openingMessage: l.openingMessage || "",
        defaultSceneState: l.defaultSceneState || "",
        imagePrompt: l.imagePrompt || "",
        imageFile: l.imageFile || "",
        mapPrompt: l.mapPrompt || "",
        mapFile: l.mapFile || "",
        gallery: Array.isArray(l.gallery) ? [...l.gallery] : [],
      };
      this.editorType = "location";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    isResidentSelected(charId: string): boolean {
      return Array.isArray(this.locationForm.residentIds) && this.locationForm.residentIds.includes(charId);
    },

    toggleLocationResident(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id) return;
      const current = Array.isArray(this.locationForm.residentIds) ? this.locationForm.residentIds : [];
      if (current.includes(id)) {
        this.locationForm.residentIds = current.filter((x) => x !== id);
      } else {
        this.locationForm.residentIds = [...current, id];
      }
    },

    isLocationPortalSelected(locId: string): boolean {
      return Array.isArray(this.locationForm.connectedLocationIds) &&
        this.locationForm.connectedLocationIds.includes(locId);
    },

    toggleLocationPortal(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id) return;
      const current = Array.isArray(this.locationForm.connectedLocationIds) ? this.locationForm.connectedLocationIds : [];
      if (current.includes(id)) {
        this.locationForm.connectedLocationIds = current.filter((x) => x !== id);
      } else {
        this.locationForm.connectedLocationIds = [...current, id];
      }
    },

    async saveLocationForm(event?: Event) {
      event?.preventDefault?.();
      const res = await fetch("./api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...this.locationForm,
          parentId: this.locationForm.parentId || undefined,
          residentIds: this.locationForm.residentIds || [],
          connectedLocationIds: this.locationForm.connectedLocationIds || [],
          imageFile: this.locationForm.imageFile || undefined,
          mapFile: this.locationForm.mapFile || undefined,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: LocationItem };
        this.locationForm = {
          ...this.locationForm,
          ...data.item,
          parentId: data.item.parentId || "",
          residentIds: Array.isArray(data.item.residentIds) ? [...data.item.residentIds] : [],
          connectedLocationIds: Array.isArray(data.item.connectedLocationIds) ? [...data.item.connectedLocationIds] : [],
          openingMessage: data.item.openingMessage || "",
          defaultSceneState: data.item.defaultSceneState || "",
          imagePrompt: data.item.imagePrompt || "",
          imageFile: data.item.imageFile || "",
          mapPrompt: data.item.mapPrompt || "",
          mapFile: data.item.mapFile || "",
        };
        await this.loadAll();
        this.notify(`Ort "${data.item.name}" gespeichert.`);
        this.closeEditor();
      }
    },

    async generateLocationImage() {
      if (!this.locationForm.id || this.locationImageLoading) return;
      this.locationImageLoading = true;
      try {
        const res = await fetch(`./api/locations/${encodeURIComponent(this.locationForm.id)}/image`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: this.locationForm.imagePrompt || undefined,
            imageModelId: this.newSessionForm.imageModelId || undefined,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          fileName: string;
          item?: { imagePrompt?: string; gallery?: ImageArchiveEntry[] };
        };
        if (!res.ok) {
          alert(data.error || "Ortsbild-Fehler");
          return;
        }
        this.locationForm.imageFile = data.fileName;
        if (data.item?.imagePrompt) {
          this.locationForm.imagePrompt = data.item.imagePrompt;
        }
        if (Array.isArray(data.item?.gallery)) {
          this.locationForm.gallery = [...data.item.gallery];
        }
        await this.loadAll();
      } finally {
        this.locationImageLoading = false;
      }
    },

    async generateLocationMap() {
      if (!this.locationForm.id || this.locationMapLoading) return;
      this.locationMapLoading = true;
      try {
        const res = await fetch(`./api/locations/${encodeURIComponent(this.locationForm.id)}/map`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: this.locationForm.mapPrompt || undefined,
            imageModelId: this.newSessionForm.imageModelId || undefined,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          fileName: string;
          item?: { mapPrompt?: string; gallery?: ImageArchiveEntry[] };
        };
        if (!res.ok) {
          alert(data.error || "Karten-Fehler");
          return;
        }
        this.locationForm.mapFile = data.fileName;
        if (data.item?.mapPrompt) {
          this.locationForm.mapPrompt = data.item.mapPrompt;
        }
        if (Array.isArray(data.item?.gallery)) {
          this.locationForm.gallery = [...data.item.gallery];
        }
        await this.loadAll();
        this.notify("Ortskarte generiert.");
      } finally {
        this.locationMapLoading = false;
      }
    },

    async uploadEntityImage(
      entityType: "characters" | "personas" | "locations",
      entityId: string,
      kind: ImageArchiveKind,
      event: Event,
    ) {
      const input = event.target as HTMLInputElement | null;
      const file = input?.files?.[0];
      if (input) input.value = "";
      if (!file || !entityId) return;

      try {
        const dataUrl = await readFileAsDataUrl(file);
        if (!dataUrl.startsWith("data:image/")) {
          alert("Bitte eine gültige Bilddatei wählen.");
          return;
        }
        const label = file.name.replace(/\.[^.]+$/, "").slice(0, 80);
        const res = await fetch(`./api/${entityType}/${encodeURIComponent(entityId)}/gallery/upload`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dataUrl, kind, label, activate: true }),
        });
        const data = (await res.json()) as {
          error?: string;
          item?: CharacterItem | PersonaItem | LocationItem;
        };
        if (!res.ok || !data.item) {
          alert(data.error || "Upload fehlgeschlagen");
          return;
        }
        if (entityType === "characters") {
          const item = data.item as CharacterItem;
          this.charForm.portraitFile = item.portraitFile || "";
          this.charForm.gallery = Array.isArray(item.gallery) ? [...item.gallery] : [];
        } else if (entityType === "personas") {
          const item = data.item as PersonaItem;
          this.personaForm.portraitFile = item.portraitFile || "";
          this.personaForm.gallery = Array.isArray(item.gallery) ? [...item.gallery] : [];
        } else {
          const item = data.item as LocationItem;
          this.locationForm.imageFile = item.imageFile || "";
          this.locationForm.mapFile = item.mapFile || "";
          this.locationForm.gallery = Array.isArray(item.gallery) ? [...item.gallery] : [];
        }
        await this.loadAll();
        this.notify("Bild im Archiv gespeichert.");
      } catch (err) {
        alert(err instanceof Error ? err.message : "Upload fehlgeschlagen");
      }
    },

    async activateEntityImage(
      entityType: "characters" | "personas" | "locations",
      entityId: string,
      fileName: string,
      kind?: ImageArchiveKind,
    ) {
      if (!entityId || !fileName) return;
      const res = await fetch(`./api/${entityType}/${encodeURIComponent(entityId)}/gallery/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName, kind }),
      });
      const data = (await res.json()) as {
        error?: string;
        item?: CharacterItem | PersonaItem | LocationItem;
      };
      if (!res.ok || !data.item) {
        alert(data.error || "Bild konnte nicht aktiviert werden");
        return;
      }
      if (entityType === "characters") {
        const item = data.item as CharacterItem;
        this.charForm.portraitFile = item.portraitFile || "";
        this.charForm.gallery = Array.isArray(item.gallery) ? [...item.gallery] : [];
      } else if (entityType === "personas") {
        const item = data.item as PersonaItem;
        this.personaForm.portraitFile = item.portraitFile || "";
        this.personaForm.gallery = Array.isArray(item.gallery) ? [...item.gallery] : [];
      } else {
        const item = data.item as LocationItem;
        this.locationForm.imageFile = item.imageFile || "";
        this.locationForm.mapFile = item.mapFile || "";
        this.locationForm.gallery = Array.isArray(item.gallery) ? [...item.gallery] : [];
      }
      await this.loadAll();
      this.notify("Aktives Bild gewechselt.");
    },

    async deleteEntityImage(
      entityType: "characters" | "personas" | "locations",
      entityId: string,
      fileName: string,
    ) {
      if (!entityId || !fileName) return;
      if (!confirm("Dieses Bild aus dem Archiv entfernen?")) return;
      const res = await fetch(
        `./api/${entityType}/${encodeURIComponent(entityId)}/gallery?file=${encodeURIComponent(fileName)}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as {
        error?: string;
        item?: CharacterItem | PersonaItem | LocationItem;
      };
      if (!res.ok || !data.item) {
        alert(data.error || "Bild konnte nicht entfernt werden");
        return;
      }
      if (entityType === "characters") {
        const item = data.item as CharacterItem;
        this.charForm.portraitFile = item.portraitFile || "";
        this.charForm.gallery = Array.isArray(item.gallery) ? [...item.gallery] : [];
      } else if (entityType === "personas") {
        const item = data.item as PersonaItem;
        this.personaForm.portraitFile = item.portraitFile || "";
        this.personaForm.gallery = Array.isArray(item.gallery) ? [...item.gallery] : [];
      } else {
        const item = data.item as LocationItem;
        this.locationForm.imageFile = item.imageFile || "";
        this.locationForm.mapFile = item.mapFile || "";
        this.locationForm.gallery = Array.isArray(item.gallery) ? [...item.gallery] : [];
      }
      await this.loadAll();
      this.notify("Bild aus Archiv entfernt.");
    },

    openImageLightbox(
      entityType: "characters" | "personas" | "locations",
      entityId: string,
      fileName: string,
      kind: ImageArchiveKind,
      label?: string,
    ) {
      if (!fileName) return;
      this.lightboxImage = { entityType, entityId, fileName, kind, label };
    },

    closeImageLightbox() {
      this.lightboxImage = null;
    },

    async elaborateLocationMap() {
      if (!this.locationForm.name?.trim() || this.locationElaborateLoading) return;
      this.locationElaborateLoading = true;
      try {
        const res = await fetch("./api/locations/elaborate-map", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: this.locationForm.id || undefined,
            name: this.locationForm.name.trim(),
            description: this.locationForm.description || "",
            atmosphere: this.locationForm.atmosphere || "",
            details: this.locationForm.details || "",
            mapPrompt: this.locationForm.mapPrompt || "",
            modelId: this.newSessionForm.modelId || undefined,
          }),
        });
        const data = (await res.json()) as { error?: string; description?: string; mapPrompt?: string };
        if (!res.ok) {
          alert(data.error || "KI-Ausarbeitung fehlgeschlagen");
          return;
        }
        if (data.description) this.locationForm.description = data.description;
        if (data.mapPrompt) this.locationForm.mapPrompt = data.mapPrompt;
        this.notify("Beschreibung & Karten-Prompt ausgearbeitet (noch speichern!).");
      } finally {
        this.locationElaborateLoading = false;
      }
    },

    async deleteLocationForm() {
      if (!this.locationForm.id) return;
      await this.deleteEntityWithGuard(
        `./api/locations/${encodeURIComponent(this.locationForm.id)}`,
        `Ort "${this.locationForm.name || this.locationForm.id}" wirklich löschen?`,
      );
    },
    // GameMaster CRUD
  };
}
