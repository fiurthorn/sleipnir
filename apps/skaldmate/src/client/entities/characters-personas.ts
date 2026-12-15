/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { CharacterItem, DatasetEvent, ImageArchiveEntry, PersonaItem, SkaldStore } from "../types.ts";

/** Editor- und Portrait-Methoden für Charaktere und Spieler-Personas. */
export function createCharacterAndPersonaMethods(): ThisType<SkaldStore> {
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
  };
}
