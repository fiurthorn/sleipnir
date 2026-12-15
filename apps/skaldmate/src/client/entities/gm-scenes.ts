/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import {
  allowExtrasToMode,
  type DatasetEvent,
  type GameMasterItem,
  modeToAllowExtras,
  type SceneTemplateItem,
  type SessionItem,
  type SkaldStore,
} from "../types.ts";

/** Spielleiter-CRUD, Szenen-Vorlagen-Editor und Direktstart in den Gruppenchat. */
export function createGmAndSceneMethods(): ThisType<SkaldStore> {
  return {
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
