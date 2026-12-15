/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import {
  allowExtrasToMode,
  type CharacterItem,
  type DatasetEvent,
  type GameMasterItem,
  type ImageArchiveEntry,
  type ImageArchiveKind,
  type LocationItem,
  modeToAllowExtras,
  type PersonaItem,
  type SceneTemplateItem,
  type SessionItem,
  type SkaldStore,
} from "./types.ts";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("Datei konnte nicht gelesen werden."));
    reader.readAsDataURL(file);
  });
}

export function createEntitiesMethods(): ThisType<SkaldStore> {
  return {
    closeEditor() {
      this.viewMode = "home";
    },

    // Character CRUD
    newCharacterForm() {
      this.charForm = {
        id: "",
        name: "",
        role: "",
        clan: "",
        tags: [],
        inventory: [],
        appearance: "",
        personality: "",
        goals: "",
        speechStyle: "",
        greeting: "",
        exampleDialogue: "",
        relationships: "",
        portraitPrompt: "",
        voiceGender: "",
        ttsVoice: this.normalizeTtsVoiceConfig(null),
        modelId: "",
        portraitFile: "",
        gallery: [],
      };
      this.charTagInput = "";
      this.editorType = "character";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    editCharacterItem(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      const c = this.characters.find((x) => x.id === id);
      if (!c) return;
      this.charForm = {
        id: c.id,
        name: c.name,
        role: c.role || "",
        clan: c.clan || "",
        tags: Array.isArray(c.tags) ? [...c.tags] : [],
        inventory: Array.isArray(c.inventory) ? [...c.inventory] : [],
        appearance: c.appearance || "",
        personality: c.personality || "",
        goals: c.goals || "",
        speechStyle: c.speechStyle || "",
        greeting: c.greeting || "",
        exampleDialogue: c.exampleDialogue || "",
        relationships: c.relationships || "",
        portraitPrompt: c.portraitPrompt || "",
        voiceGender: c.voiceGender || "",
        ttsVoice: this.normalizeTtsVoiceConfig(c.ttsVoice),
        modelId: c.modelId || "",
        portraitFile: c.portraitFile || "",
        gallery: Array.isArray(c.gallery) ? [...c.gallery] : [],
      };
      this.charTagInput = "";
      this.editorType = "character";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    async saveCharacterForm(event?: Event) {
      event?.preventDefault?.();
      if (this.charTagInput.trim()) {
        this.addCharTagFromInput();
      }
      if (this.charInventoryInput.trim()) {
        this.addCharInventoryFromInput();
      }
      const res = await fetch("./api/characters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...this.charForm,
          tags: Array.isArray(this.charForm.tags) ? this.charForm.tags : [],
          inventory: Array.isArray(this.charForm.inventory) ? this.charForm.inventory : [],
          modelId: this.charForm.modelId || undefined,
          portraitFile: this.charForm.portraitFile || undefined,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        alert(errData.error || "Charakter konnte nicht gespeichert werden.");
        return;
      }
      const data = (await res.json()) as { item: CharacterItem };
      this.charForm = {
        ...this.charForm,
        ...data.item,
        clan: data.item.clan || "",
        tags: Array.isArray(data.item.tags) ? [...data.item.tags] : [],
        inventory: Array.isArray(data.item.inventory) ? [...data.item.inventory] : [],
        exampleDialogue: data.item.exampleDialogue || "",
        relationships: data.item.relationships || "",
        portraitPrompt: data.item.portraitPrompt || "",
        modelId: data.item.modelId || "",
        portraitFile: data.item.portraitFile || "",
      };
      await this.loadAll();
      this.notify(`Charakter "${data.item.name}" gespeichert.`);
    },

    async deleteEntityWithGuard(url: string, confirmMessage: string) {
      if (!confirm(confirmMessage)) return;
      const res = await fetch(url, { method: "DELETE" });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        alert(errData.error || "Löschen fehlgeschlagen.");
        return;
      }
      await this.loadAll();
      this.closeEditor();
    },

    async deleteCharacterForm() {
      if (!this.charForm.id) return;
      await this.deleteEntityWithGuard(
        `./api/characters/${encodeURIComponent(this.charForm.id)}`,
        `Charakter "${this.charForm.name || this.charForm.id}" wirklich löschen?`,
      );
    },

    async generatePortrait() {
      if (!this.charForm.id || this.portraitLoading) return;
      this.portraitLoading = true;
      try {
        const res = await fetch(`./api/characters/${encodeURIComponent(this.charForm.id)}/portrait`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: this.charForm.portraitPrompt || undefined,
            imageModelId: this.newSessionForm.imageModelId || undefined,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          fileName: string;
          item?: { portraitPrompt?: string; gallery?: ImageArchiveEntry[] };
        };
        if (!res.ok) {
          alert(data.error || "Porträt-Fehler");
          return;
        }
        this.charForm.portraitFile = data.fileName;
        if (data.item?.portraitPrompt) {
          this.charForm.portraitPrompt = data.item.portraitPrompt;
        }
        if (Array.isArray(data.item?.gallery)) {
          this.charForm.gallery = [...data.item.gallery];
        }
        await this.loadAll();
      } finally {
        this.portraitLoading = false;
      }
    },

    async deletePortrait() {
      if (!this.charForm.id || !this.charForm.portraitFile) return;
      if (!confirm(`Porträt von "${this.charForm.name || this.charForm.id}" wirklich löschen?`)) return;
      const res = await fetch(`./api/characters/${encodeURIComponent(this.charForm.id)}/portrait`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        alert(data.error || "Porträt konnte nicht gelöscht werden.");
        return;
      }
      this.charForm.portraitFile = "";
      await this.loadAll();
      this.notify("Porträt entfernt.");
    },

    // Persona CRUD
    newPersonaForm() {
      this.personaForm = {
        id: "",
        name: "",
        role: "",
        appearance: "",
        traits: "",
        background: "",
        voiceGender: "",
        ttsVoice: this.normalizeTtsVoiceConfig(null),
        portraitFile: "",
        gallery: [],
        isDefault: false,
      };
      this.editorType = "persona";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    editPersonaItem(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      const p = this.personas.find((x) => x.id === id);
      if (!p) return;
      this.personaForm = {
        id: p.id,
        name: p.name,
        role: p.role || "",
        appearance: p.appearance || "",
        traits: p.traits || "",
        background: p.background || "",
        voiceGender: p.voiceGender || "",
        ttsVoice: this.normalizeTtsVoiceConfig(p.ttsVoice),
        portraitFile: p.portraitFile || "",
        gallery: Array.isArray(p.gallery) ? [...p.gallery] : [],
        isDefault: Boolean(p.isDefault),
      };
      this.editorType = "persona";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    async savePersonaForm(event?: Event) {
      event?.preventDefault?.();
      const res = await fetch("./api/personas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...this.personaForm,
          portraitFile: this.personaForm.portraitFile || undefined,
          isDefault: Boolean(this.personaForm.isDefault),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: PersonaItem };
        this.personaForm = {
          ...this.personaForm,
          ...data.item,
          portraitFile: data.item.portraitFile || "",
          isDefault: Boolean(data.item.isDefault),
        };
        await this.loadAll();
        this.notify(`Persona "${data.item.name}" gespeichert.`);
        this.closeEditor();
      }
    },

    async generatePersonaPortrait() {
      if (!this.personaForm.id || this.personaPortraitLoading) return;
      this.personaPortraitLoading = true;
      try {
        const res = await fetch(`./api/personas/${encodeURIComponent(this.personaForm.id)}/portrait`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageModelId: this.newSessionForm.imageModelId || undefined }),
        });
        const data = (await res.json()) as {
          error?: string;
          fileName: string;
          item?: { gallery?: ImageArchiveEntry[] };
        };
        if (!res.ok) {
          alert(data.error || "Porträt-Fehler");
          return;
        }
        this.personaForm.portraitFile = data.fileName;
        if (Array.isArray(data.item?.gallery)) {
          this.personaForm.gallery = [...data.item.gallery];
        }
        await this.loadAll();
      } finally {
        this.personaPortraitLoading = false;
      }
    },

    async deletePersonaPortrait() {
      if (!this.personaForm.id || !this.personaForm.portraitFile) return;
      if (!confirm(`Porträt von "${this.personaForm.name || this.personaForm.id}" wirklich löschen?`)) return;
      const res = await fetch(`./api/personas/${encodeURIComponent(this.personaForm.id)}/portrait`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        alert(data.error || "Porträt konnte nicht gelöscht werden.");
        return;
      }
      this.personaForm.portraitFile = "";
      await this.loadAll();
      this.notify("Porträt entfernt.");
    },

    async deletePersonaForm() {
      if (!this.personaForm.id) return;
      await this.deleteEntityWithGuard(
        `./api/personas/${encodeURIComponent(this.personaForm.id)}`,
        `Persona "${this.personaForm.name || this.personaForm.id}" wirklich löschen?`,
      );
    },

    // Location CRUD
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
    newGmForm() {
      this.gmForm = {
        id: "",
        name: "",
        style: "neutral",
        narrationFrequency: "dann_und_wann",
        systemPrompt: "",
        voiceGender: "",
        ttsVoice: this.normalizeTtsVoiceConfig(null),
        modelId: "",
        allowExtras: true,
        allowLocations: true,
      };
      this.editorType = "gamemaster";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    editGmItem(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      const g = this.gameMasters.find((x) => x.id === id);
      if (!g) return;
      this.gmForm = {
        id: g.id,
        name: g.name,
        style: g.style || "neutral",
        narrationFrequency: g.narrationFrequency || "dann_und_wann",
        systemPrompt: g.systemPrompt || "",
        voiceGender: g.voiceGender || "",
        ttsVoice: this.normalizeTtsVoiceConfig(g.ttsVoice),
        modelId: g.modelId || "",
        allowExtras: g.allowExtras !== false,
        allowLocations: g.allowLocations !== false,
      };
      this.editorType = "gamemaster";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    async saveGmForm(event?: Event) {
      event?.preventDefault?.();
      const res = await fetch("./api/gamemasters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...this.gmForm,
          modelId: this.gmForm.modelId || undefined,
          allowExtras: Boolean(this.gmForm.allowExtras),
          allowLocations: Boolean(this.gmForm.allowLocations),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item?: GameMasterItem };
        await this.loadAll();
        this.notify(`Spielleiter "${data.item?.name || this.gmForm.name}" gespeichert.`);
        this.closeEditor();
      }
    },

    async deleteGmForm() {
      if (!this.gmForm.id) return;
      await this.deleteEntityWithGuard(
        `./api/gamemasters/${encodeURIComponent(this.gmForm.id)}`,
        `Spielleiter "${this.gmForm.name || this.gmForm.id}" wirklich löschen?`,
      );
    },

    // Scene Template CRUD & Quick Start
    newSceneForm() {
      const defPersona = this.personas.find((p) => p.isDefault);
      this.sceneForm = {
        id: "",
        title: "",
        locationId: this.locations[0]?.id || "",
        personaId: defPersona?.id || "",
        characterIds: [],
        gameMasterId: this.gameMasters[0]?.id || "chronist",
        modelId: this.textModels[0]?.id || "",
        imageModelId: this.imageModels[0]?.id || "",
        allowExtrasMode: "",
        allowLocationsMode: "",
        openingMessage: "",
        storyTime: "",
        sceneState: "",
        inventory: [],
        gmNotes: "",
      };
      this.sceneInventoryInput = "";
      this.editorType = "scene";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    editSceneItem(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      const sc = this.scenes.find((x) => x.id === id);
      if (!sc) return;
      this.sceneForm = {
        id: sc.id,
        title: sc.title,
        locationId: sc.locationId,
        personaId: sc.personaId || "",
        characterIds: Array.isArray(sc.characterIds) ? [...sc.characterIds] : [],
        gameMasterId: sc.gameMasterId || "chronist",
        modelId: sc.modelId || "",
        imageModelId: sc.imageModelId || "",
        allowExtrasMode: allowExtrasToMode(sc.allowExtras),
        allowLocationsMode: allowExtrasToMode(sc.allowLocations),
        openingMessage: sc.openingMessage || "",
        storyTime: sc.storyTime || "",
        sceneState: sc.sceneState || "",
        inventory: Array.isArray(sc.inventory) ? [...sc.inventory] : [],
        gmNotes: sc.gmNotes || "",
      };
      this.sceneInventoryInput = "";
      this.editorType = "scene";
      this.viewMode = "editor";
      this.mobileMenuOpen = false;
    },

    isSceneCharSelected(charId: string): boolean {
      return Array.isArray(this.sceneForm.characterIds) && this.sceneForm.characterIds.includes(charId);
    },

    toggleSceneChar(event: DatasetEvent) {
      const id = event?.currentTarget?.dataset?.id;
      if (!id) return;
      const current = Array.isArray(this.sceneForm.characterIds) ? this.sceneForm.characterIds : [];
      if (current.includes(id)) {
        this.sceneForm.characterIds = current.filter((x) => x !== id);
      } else {
        this.sceneForm.characterIds = [...current, id];
      }
    },

    async saveSceneForm(event?: Event) {
      event?.preventDefault?.();
      if (this.sceneInventoryInput.trim()) {
        this.addSceneInventoryFromInput();
      }
      const { allowExtrasMode, allowLocationsMode, ...scenePayload } = this.sceneForm;
      const res = await fetch("./api/scenes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...scenePayload,
          inventory: Array.isArray(this.sceneForm.inventory) ? this.sceneForm.inventory : [],
          personaId: this.sceneForm.personaId || undefined,
          modelId: this.sceneForm.modelId || undefined,
          imageModelId: this.sceneForm.imageModelId || undefined,
          allowExtras: modeToAllowExtras(allowExtrasMode),
          allowLocations: modeToAllowExtras(allowLocationsMode),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: SceneTemplateItem };
        this.sceneForm = {
          ...this.sceneForm,
          ...data.item,
          personaId: data.item.personaId || "",
          characterIds: Array.isArray(data.item.characterIds) ? [...data.item.characterIds] : [],
          modelId: data.item.modelId || "",
          imageModelId: data.item.imageModelId || "",
          allowExtrasMode: allowExtrasToMode(data.item.allowExtras),
          allowLocationsMode: allowExtrasToMode(data.item.allowLocations),
          openingMessage: data.item.openingMessage || "",
          storyTime: data.item.storyTime || "",
          sceneState: data.item.sceneState || "",
          inventory: Array.isArray(data.item.inventory) ? [...data.item.inventory] : [],
          gmNotes: data.item.gmNotes || "",
        };
        await this.loadAll();
        this.notify(`Szene "${data.item.title}" gespeichert.`);
      }
    },

    async deleteSceneForm() {
      if (!this.sceneForm.id) return;
      if (!confirm(`Szene "${this.sceneForm.title || this.sceneForm.id}" wirklich löschen?`)) return;
      const res = await fetch(`./api/scenes/${encodeURIComponent(this.sceneForm.id)}`, { method: "DELETE" });
      if (res.ok) {
        await this.loadAll();
        this.notify("Szene gelöscht.");
        this.closeEditor();
      }
    },

    async startChatFromScene(event: DatasetEvent) {
      event?.stopPropagation?.();
      const id = event?.currentTarget?.dataset?.id;
      if (!id || this.sceneStartLoading) return;
      this.sceneStartLoading = true;
      try {
        const res = await fetch(`./api/scenes/${encodeURIComponent(id)}/start`, {
          method: "POST",
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          alert(errData.error || "Aktion fehlgeschlagen.");
          return;
        }
        const data = (await res.json()) as { item: SessionItem };
        this.sessions = [data.item, ...this.sessions];
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionGameMasterIdDraft = data.item.gameMasterId || "chronist";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
        this.sessionAllowLocationsDraft = allowExtrasToMode(data.item.allowLocations);
        this.storyTimeDraft = data.item.storyTime || "";
        this.sceneStateDraft = data.item.sceneState || "";
        this.gmNotesDraft = data.item.gmNotes || "";
        this.compressedSummaryDraft = data.item.compressedSummary || "";
        this.sidebarTab = "sessions";
        this.viewMode = "chat";
        this.mobileMenuOpen = false;
        this.scrollToBottom();
      } finally {
        this.sceneStartLoading = false;
      }
    },

    async startChatFromSceneForm() {
      if (!this.sceneForm.title?.trim() || !this.sceneForm.locationId || this.creatingSession) return;
      this.creatingSession = true;
      try {
        const res = await fetch("./api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: this.sceneForm.title.trim(),
            locationId: this.sceneForm.locationId,
            personaId: this.sceneForm.personaId || undefined,
            characterIds: this.sceneForm.characterIds || [],
            gameMasterId: this.sceneForm.gameMasterId || "chronist",
            modelId: this.sceneForm.modelId || undefined,
            imageModelId: this.sceneForm.imageModelId || undefined,
            allowExtras: modeToAllowExtras(this.sceneForm.allowExtrasMode),
            allowLocations: modeToAllowExtras(this.sceneForm.allowLocationsMode),
            storyTime: this.sceneForm.storyTime || "",
            sceneState: this.sceneForm.sceneState || "",
            gmNotes: this.sceneForm.gmNotes || "",
            openingMessage: this.sceneForm.openingMessage || undefined,
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          alert(errData.error || "Aktion fehlgeschlagen.");
          return;
        }
        const data = (await res.json()) as { item: SessionItem };
        this.sessions = [data.item, ...this.sessions];
        this.activeSession = data.item;
        this.sessionTitleDraft = data.item.title || "";
        this.sessionGameMasterIdDraft = data.item.gameMasterId || "chronist";
        this.sessionModelIdDraft = data.item.modelId || "";
        this.sessionImageModelIdDraft = data.item.imageModelId || "";
        this.sessionAllowExtrasDraft = allowExtrasToMode(data.item.allowExtras);
        this.sessionAllowLocationsDraft = allowExtrasToMode(data.item.allowLocations);
        this.storyTimeDraft = data.item.storyTime || "";
        this.sceneStateDraft = data.item.sceneState || "";
        this.gmNotesDraft = data.item.gmNotes || "";
        this.compressedSummaryDraft = data.item.compressedSummary || "";
        this.sidebarTab = "sessions";
        this.viewMode = "chat";
        this.scrollToBottom();
      } finally {
        this.creatingSession = false;
      }
    },

    async saveNewSessionAsScene() {
      if (!this.newSessionForm.title?.trim() || !this.newSessionForm.locationId) {
        alert("Bitte Titel und Ort angeben.");
        return;
      }
      const res = await fetch("./api/scenes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: this.newSessionForm.title.trim(),
          locationId: this.newSessionForm.locationId,
          personaId: this.newSessionForm.personaId || undefined,
          characterIds: this.newSessionForm.characterIds || [],
          gameMasterId: this.newSessionForm.gameMasterId || "chronist",
          modelId: this.newSessionForm.modelId || undefined,
          imageModelId: this.newSessionForm.imageModelId || undefined,
          allowExtras: modeToAllowExtras(this.newSessionForm.allowExtrasMode),
          allowLocations: modeToAllowExtras(this.newSessionForm.allowLocationsMode),
          storyTime: this.newSessionForm.storyTime || "",
          openingMessage: this.newSessionForm.openingMessage || "",
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: { title: string } };
        await this.loadAll();
        this.notify(`Szene "${data.item.title}" gespeichert.`);
      }
    },
  };
}
