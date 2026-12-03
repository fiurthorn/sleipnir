/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { CollectionEntry, CollectionField, CollectionSummary, NotemateStore } from "./types.ts";

export function createCollectionsMethods(): ThisType<NotemateStore> {
  return {
    async refreshCollections() {
      try {
        const res = await fetch("./api/collections");
        if (!res.ok) return;
        const data = (await res.json()) as { collections?: CollectionSummary[] };
        this.collectionsList = data.collections || [];
        if (this.collectionsList.length === 0) {
          this.activeCollectionId = "";
          this.activeCollectionTitle = "";
          this.activeCollectionDescription = "";
          this.activeCollectionFields = [];
          this.collectionEntries = [];
          return;
        }
        const exists = this.collectionsList.some((c) => c.id === this.activeCollectionId);
        const targetId = exists ? this.activeCollectionId : this.collectionsList[0].id;
        await this.loadCollection(targetId);
      } catch (err) {
        console.error("Failed to load collections:", err);
      }
    },

    async loadCollection(id: string) {
      if (!id) {
        this.activeCollectionId = "";
        return;
      }
      this.activeCollectionId = id;
      try {
        const params = new URLSearchParams();
        if (this.collectionQuery && this.collectionQuery.trim()) {
          params.set("q", this.collectionQuery.trim());
        }
        if (this.collectionSortBy) {
          params.set("sortBy", this.collectionSortBy);
          params.set("sortDir", this.collectionSortDir || "desc");
        }
        const res = await fetch(`./api/collections/${encodeURIComponent(id)}?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          collection?: { title?: string; description?: string; fields?: CollectionField[] };
          entries?: CollectionEntry[];
        };
        this.activeCollectionTitle = data.collection?.title || id;
        this.activeCollectionDescription = data.collection?.description || "";
        this.activeCollectionFields = data.collection?.fields || [];
        this.collectionEntries = data.entries || [];
      } catch (err) {
        console.error("Failed to load collection:", err);
      }
    },

    async sortCollectionBy(fieldKey: string) {
      if (this.collectionSortBy === fieldKey) {
        this.collectionSortDir = this.collectionSortDir === "asc" ? "desc" : "asc";
      } else {
        this.collectionSortBy = fieldKey;
        this.collectionSortDir = "asc";
      }
      await this.loadCollection(this.activeCollectionId);
    },

    formatCollectionCell(entry: CollectionEntry, field: CollectionField): string {
      const val = entry?.data?.[field.key];
      if (val === undefined || val === null || val === "") return "—";
      if (field.type === "list-of-x" && Array.isArray(val)) {
        return val.join(", ");
      }
      if (field.type === "currency" && typeof val === "number") {
        return val.toLocaleString("de-DE", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }) + (field.unit ? " " + field.unit : " €");
      }
      if ((field.type === "number" || field.type === "integer") && typeof val === "number") {
        return val.toLocaleString("de-DE") + (field.unit ? " " + field.unit : "");
      }
      return String(val);
    },

    getCollectionFieldValue(key: string): string {
      if (!this.collectionEntryForm || !key) return "";
      const val = this.collectionEntryForm[key];
      return val === undefined || val === null ? "" : String(val);
    },

    setCollectionFieldValue(key: string, value: string) {
      if (!this.collectionEntryForm) this.collectionEntryForm = {};
      this.collectionEntryForm[key] = value;
    },

    updateSchemaField(idx: number, prop: keyof CollectionField, value: unknown) {
      const field = this.collectionSchemaFields[idx];
      if (!field) return;
      (field as unknown as Record<string, unknown>)[prop] = value;
      if (prop === "label") {
        this.syncSchemaFieldKey(idx);
      }
    },

    openCollectionEntryModal(entry: CollectionEntry | null) {
      this.collectionFormError = "";
      this.collectionEditingEntryId = entry ? entry.id : "";
      const form: Record<string, string> = {};
      for (const field of this.activeCollectionFields) {
        const existingVal = entry?.data?.[field.key];
        if (existingVal === undefined || existingVal === null) {
          form[field.key] = "";
        } else if (field.type === "list-of-x" && Array.isArray(existingVal)) {
          form[field.key] = existingVal.join(", ");
        } else {
          form[field.key] = String(existingVal);
        }
      }
      this.collectionEntryForm = form;
      this.collectionEntryModalOpen = true;
    },

    closeCollectionEntryModal() {
      this.collectionEntryModalOpen = false;
      this.collectionEditingEntryId = "";
      this.collectionFormError = "";
    },

    async saveCollectionEntry() {
      this.collectionFormError = "";
      const id = this.activeCollectionId;
      if (!id) return;
      const payload: Record<string, string> = {};
      for (const field of this.activeCollectionFields) {
        payload[field.key] = this.collectionEntryForm[field.key];
      }
      const isEdit = Boolean(this.collectionEditingEntryId);
      const url = isEdit
        ? `./api/collections/${encodeURIComponent(id)}/entries/${encodeURIComponent(this.collectionEditingEntryId)}`
        : `./api/collections/${encodeURIComponent(id)}/entries`;
      try {
        const res = await fetch(url, {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: payload }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          this.collectionFormError = data.error || "Speichern fehlgeschlagen";
          return;
        }
        this.closeCollectionEntryModal();
        await this.refreshCollections();
      } catch (err) {
        this.collectionFormError = err instanceof Error ? err.message : "Netzwerkfehler";
      }
    },

    async deleteCollectionEntry(entryId: string) {
      if (!this.activeCollectionId || !entryId) return;
      if (!confirm("Eintrag wirklich löschen?")) return;
      try {
        const res = await fetch(
          `./api/collections/${encodeURIComponent(this.activeCollectionId)}/entries/${encodeURIComponent(entryId)}`,
          { method: "DELETE" },
        );
        if (res.ok) {
          await this.refreshCollections();
        }
      } catch (err) {
        console.error("Failed to delete entry:", err);
      }
    },

    openCollectionSchemaModal(editMode: boolean) {
      this.collectionFormError = "";
      this.collectionSchemaEditMode = Boolean(editMode);
      if (editMode && this.activeCollectionId) {
        this.collectionSchemaTitle = this.activeCollectionTitle;
        this.collectionSchemaDescription = this.activeCollectionDescription;
        this.collectionSchemaFields = this.activeCollectionFields.map((f) => ({
          key: f.key,
          label: f.label,
          type: f.type,
          itemType: f.itemType || "string",
          unit: f.unit || "",
          required: Boolean(f.required),
        }));
      } else {
        this.collectionSchemaTitle = "";
        this.collectionSchemaDescription = "";
        this.collectionSchemaFields = [
          { key: "datum", label: "Datum", type: "date", itemType: "string", unit: "", required: true },
          { key: "wert", label: "Wert", type: "number", itemType: "string", unit: "", required: true },
        ];
      }
      this.collectionSchemaModalOpen = true;
    },

    closeCollectionSchemaModal() {
      this.collectionSchemaModalOpen = false;
      this.collectionFormError = "";
    },

    addSchemaField() {
      this.collectionSchemaFields.push({
        key: "",
        label: "",
        type: "string",
        itemType: "string",
        unit: "",
        required: false,
      });
    },

    removeSchemaField(idx: number) {
      if (this.collectionSchemaFields.length <= 1) return;
      this.collectionSchemaFields.splice(idx, 1);
    },

    syncSchemaFieldKey(idx: number) {
      const field = this.collectionSchemaFields[idx];
      if (!field || this.collectionSchemaEditMode) return;
      field.key = String(field.label || "")
        .toLowerCase()
        .replace(/ä/g, "ae")
        .replace(/ö/g, "oe")
        .replace(/ü/g, "ue")
        .replace(/ß/g, "ss")
        .replace(/[^a-z0-9_]+/g, "_")
        .replace(/^[^a-z]+/, "")
        .replace(/_+$/, "");
    },

    async saveCollectionSchema() {
      this.collectionFormError = "";
      const fields = this.collectionSchemaFields.map((f) => ({
        key: String(f.key || "").trim(),
        label: String(f.label || "").trim(),
        type: f.type,
        ...(f.type === "list-of-x" ? { itemType: f.itemType || "string" } : {}),
        ...(f.unit && String(f.unit).trim() ? { unit: String(f.unit).trim() } : {}),
        ...(f.required ? { required: true } : {}),
      }));
      const body = {
        title: String(this.collectionSchemaTitle || "").trim(),
        description: String(this.collectionSchemaDescription || "").trim(),
        fields,
      };
      const isEdit = this.collectionSchemaEditMode && this.activeCollectionId;
      const url = isEdit ? `./api/collections/${encodeURIComponent(this.activeCollectionId)}` : "./api/collections";
      try {
        const res = await fetch(url, {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = (await res.json()) as { error?: string; collection?: { id?: string } };
        if (!res.ok) {
          this.collectionFormError = data.error || "Sammlung konnte nicht gespeichert werden";
          return;
        }
        const savedId = data.collection?.id || this.activeCollectionId;
        this.closeCollectionSchemaModal();
        this.activeCollectionId = savedId;
        await this.refreshCollections();
      } catch (err) {
        this.collectionFormError = err instanceof Error ? err.message : "Netzwerkfehler";
      }
    },
  };
}
