/**
 * @project Sleipnir Stack / Notemate Collections
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { join, resolve } from "@std/path";

const COLLECTION_ID_REGEX = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const FIELD_KEY_REGEX = /^[a-z][a-z0-9_]{0,63}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/;

export const VALID_SCALAR_TYPES = [
  "string",
  "date",
  "datetime",
  "currency",
  "number",
  "integer",
] as const;

export const VALID_FIELD_TYPES = [
  ...VALID_SCALAR_TYPES,
  "list-of-x",
] as const;

export type CollectionScalarType = (typeof VALID_SCALAR_TYPES)[number];
export type CollectionFieldType = (typeof VALID_FIELD_TYPES)[number];

export interface CollectionField {
  key: string;
  label: string;
  type: CollectionFieldType;
  itemType?: CollectionScalarType;
  unit?: string;
  required?: boolean;
}

export interface CollectionEntry {
  id: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionData {
  id: string;
  title: string;
  description?: string;
  fields: CollectionField[];
  entries: CollectionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface CollectionSummary {
  id: string;
  title: string;
  description?: string;
  fieldCount: number;
  entryCount: number;
  updatedAt: string;
}

export interface CollectionQueryOptions {
  query?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export interface CollectionQueryResult {
  collection: Omit<CollectionData, "entries">;
  total: number;
  entries: CollectionEntry[];
}

export interface CreateCollectionInput {
  id?: string;
  title: string;
  description?: string;
  fields: CollectionField[];
}

export interface UpdateCollectionSchemaInput {
  title?: string;
  description?: string;
  fields?: CollectionField[];
}

function slugifyId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function parseLocaleNumber(raw: unknown): number {
  if (typeof raw === "number") {
    return raw;
  }
  if (typeof raw !== "string") {
    return Number.NaN;
  }
  const trimmed = raw.trim().replace(/\s+/g, "");
  if (!trimmed) return Number.NaN;
  // Support German "1.234,56" or "12,50" as well as "1234.56"
  const normalized = trimmed.includes(",") ? trimmed.replace(/\./g, "").replace(",", ".") : trimmed;
  return Number(normalized);
}

function validateIsoDate(raw: string): string {
  const trimmed = raw.trim();
  if (!DATE_REGEX.test(trimmed)) {
    throw new Error(`Ungültiges Datum '${raw}'. Erwartet: YYYY-MM-DD.`);
  }
  const [y, m, d] = trimmed.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    throw new Error(`Ungültiges Kalenderdatum '${raw}'.`);
  }
  return trimmed;
}

function validateIsoDatetime(raw: string): string {
  const trimmed = raw.trim();
  if (!DATETIME_REGEX.test(trimmed)) {
    throw new Error(`Ungültiger Zeitstempel '${raw}'. Erwartet: YYYY-MM-DDTHH:MM.`);
  }
  const normalized = trimmed.replace(" ", "T");
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Ungültiger Zeitstempel '${raw}'.`);
  }
  return normalized;
}

export function coerceScalarValue(
  value: unknown,
  type: CollectionScalarType,
  fieldLabel: string,
): unknown {
  if (value === null || value === undefined || value === "") {
    return undefined;
  }

  switch (type) {
    case "string": {
      return String(value).trim();
    }
    case "date": {
      if (typeof value !== "string") {
        throw new Error(`Feld '${fieldLabel}': Datum als String (YYYY-MM-DD) erwartet.`);
      }
      return validateIsoDate(value);
    }
    case "datetime": {
      if (typeof value !== "string") {
        throw new Error(`Feld '${fieldLabel}': Zeitstempel als String erwartet.`);
      }
      return validateIsoDatetime(value);
    }
    case "number": {
      const num = parseLocaleNumber(value);
      if (!Number.isFinite(num)) {
        throw new Error(`Feld '${fieldLabel}': Ungültige Zahl '${String(value)}'.`);
      }
      return num;
    }
    case "currency": {
      const cleaned = typeof value === "string" ? value.replace(/[€$£CHF]/gi, "").trim() : value;
      const num = parseLocaleNumber(cleaned);
      if (!Number.isFinite(num)) {
        throw new Error(`Feld '${fieldLabel}': Ungültiger Betrag '${String(value)}'.`);
      }
      return Math.round(num * 100) / 100;
    }
    case "integer": {
      const num = parseLocaleNumber(value);
      if (!Number.isFinite(num) || !Number.isInteger(num)) {
        throw new Error(`Feld '${fieldLabel}': Ganzzahl erwartet, erhalten '${String(value)}'.`);
      }
      return num;
    }
  }
}

export function coerceFieldValue(
  value: unknown,
  field: CollectionField,
): unknown {
  if (field.type !== "list-of-x") {
    return coerceScalarValue(value, field.type, field.label);
  }

  if (value === null || value === undefined || value === "") {
    return [];
  }

  const itemType: CollectionScalarType = field.itemType ?? "string";
  const rawItems = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean) : null;

  if (!rawItems) {
    throw new Error(`Feld '${field.label}': Liste erwartet.`);
  }

  const result: unknown[] = [];
  for (const item of rawItems) {
    const coerced = coerceScalarValue(item, itemType, field.label);
    if (coerced !== undefined) {
      result.push(coerced);
    }
  }
  return result;
}

export function normalizeFields(rawFields: readonly CollectionField[]): CollectionField[] {
  if (!Array.isArray(rawFields) || rawFields.length === 0) {
    throw new Error("Eine Sammlung benötigt mindestens ein Feld.");
  }

  const seen = new Set<string>();
  const normalized: CollectionField[] = [];

  for (const field of rawFields) {
    const key = typeof field.key === "string" ? field.key.trim() : "";
    const label = typeof field.label === "string" ? field.label.trim() : key;
    if (!key || !FIELD_KEY_REGEX.test(key)) {
      throw new Error(
        `Ungültiger Feld-Key '${key}'. Erlaubt: Buchstaben, Ziffern und Unterstrich (muss mit Buchstabe beginnen).`,
      );
    }
    const lowerKey = key.toLowerCase();
    if (seen.has(lowerKey)) {
      throw new Error(`Doppelter Feld-Key '${key}'.`);
    }
    seen.add(lowerKey);

    if (!VALID_FIELD_TYPES.includes(field.type)) {
      throw new Error(`Ungültiger Feldtyp '${String(field.type)}' für '${key}'.`);
    }

    let itemType: CollectionScalarType | undefined;
    if (field.type === "list-of-x") {
      const candidate = field.itemType ?? "string";
      if (!VALID_SCALAR_TYPES.includes(candidate)) {
        throw new Error(`Ungültiger list-of-x Basistyp '${String(candidate)}' für '${key}'.`);
      }
      itemType = candidate;
    }

    normalized.push({
      key,
      label: label || key,
      type: field.type,
      ...(itemType ? { itemType } : {}),
      ...(field.unit?.trim() ? { unit: field.unit.trim() } : {}),
      ...(field.required ? { required: true } : {}),
    });
  }

  return normalized;
}

export function validateEntryData(
  fields: readonly CollectionField[],
  rawData: Record<string, unknown>,
  existingData?: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = existingData ? { ...existingData } : {};

  for (const field of fields) {
    const hasIncoming = Object.prototype.hasOwnProperty.call(rawData, field.key);
    if (!hasIncoming && existingData) {
      if (field.required && (result[field.key] === undefined || result[field.key] === null)) {
        throw new Error(`Pflichtfeld '${field.label}' fehlt.`);
      }
      continue;
    }

    const coerced = coerceFieldValue(rawData[field.key], field);
    const isEmpty = coerced === undefined ||
      (Array.isArray(coerced) && coerced.length === 0) ||
      coerced === "";

    if (field.required && isEmpty) {
      throw new Error(`Pflichtfeld '${field.label}' darf nicht leer sein.`);
    }

    if (coerced === undefined) {
      delete result[field.key];
    } else {
      result[field.key] = coerced;
    }
  }

  return result;
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return 1;
  if (b === undefined || b === null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "de", { numeric: true });
}

function formatCsvCell(val: unknown): string {
  if (val === undefined || val === null) return "";
  const str = Array.isArray(val) ? val.join(", ") : String(val);
  if (str.includes(";") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export class CollectionStorage {
  private collectionsDir: string;
  private writeLocks = new Map<string, Promise<void>>();

  constructor(config?: { dataDir?: string }) {
    const rawDir = config?.dataDir || Deno.env.get("NOTEMATE_DATA_DIR") || "./data/notes";
    this.collectionsDir = join(resolve(rawDir), ".collections");
    this.ensureDirSync();
  }

  private ensureDirSync(): void {
    try {
      Deno.mkdirSync(this.collectionsDir, { recursive: true });
    } catch (err) {
      console.error("Failed to initialize collections directory:", err);
    }
  }

  private resolvePath(collectionId: string): string {
    const clean = typeof collectionId === "string" ? collectionId.trim() : "";
    if (!clean || !COLLECTION_ID_REGEX.test(clean)) {
      throw new Error("Ungültige Sammlungs-ID.");
    }
    const target = resolve(this.collectionsDir, `${clean}.json`);
    if (!target.startsWith(this.collectionsDir)) {
      throw new Error("Zugriff verweigert.");
    }
    return target;
  }

  private withLock<T>(id: string, task: () => Promise<T>): Promise<T> {
    const prev = this.writeLocks.get(id) ?? Promise.resolve();
    const next = prev.then(task, task);
    const settled = next.then(() => undefined, () => undefined);
    this.writeLocks.set(id, settled);
    return next;
  }

  private async readCollectionRaw(id: string): Promise<CollectionData> {
    const path = this.resolvePath(id);
    try {
      const content = await Deno.readTextFile(path);
      return JSON.parse(content) as CollectionData;
    } catch (err) {
      if (err instanceof Deno.errors.NotFound) {
        throw new Error(`Sammlung '${id}' nicht gefunden.`);
      }
      throw err;
    }
  }

  private async writeCollectionAtomic(data: CollectionData): Promise<void> {
    const path = this.resolvePath(data.id);
    const tmpPath = `${path}.tmp-${crypto.randomUUID()}`;
    await Deno.writeTextFile(tmpPath, JSON.stringify(data, null, 2) + "\n");
    await Deno.rename(tmpPath, path);
  }

  async listCollections(): Promise<CollectionSummary[]> {
    this.ensureDirSync();
    const summaries: CollectionSummary[] = [];
    for await (const entry of Deno.readDir(this.collectionsDir)) {
      if (!entry.isFile || !entry.name.endsWith(".json") || entry.name.includes(".tmp-")) {
        continue;
      }
      const id = entry.name.slice(0, -5);
      try {
        const col = await this.readCollectionRaw(id);
        summaries.push({
          id: col.id,
          title: col.title,
          description: col.description,
          fieldCount: col.fields.length,
          entryCount: col.entries.length,
          updatedAt: col.updatedAt,
        });
      } catch {
        // Ignore corrupted file
      }
    }
    summaries.sort((a, b) => a.title.localeCompare(b.title, "de"));
    return summaries;
  }

  async getCollection(id: string): Promise<CollectionData> {
    return await this.readCollectionRaw(id);
  }

  async createCollection(input: CreateCollectionInput): Promise<CollectionData> {
    const title = typeof input.title === "string" ? input.title.trim() : "";
    if (!title) {
      throw new Error("Titel der Sammlung darf nicht leer sein.");
    }
    const id = input.id?.trim() ? slugifyId(input.id) : slugifyId(title);
    if (!id || !COLLECTION_ID_REGEX.test(id)) {
      throw new Error("Konnte keine gültige Sammlungs-ID erzeugen.");
    }

    const fields = normalizeFields(input.fields);
    const path = this.resolvePath(id);

    return await this.withLock(id, async () => {
      try {
        await Deno.stat(path);
        throw new Error(`Sammlung '${id}' existiert bereits.`);
      } catch (err) {
        if (!(err instanceof Deno.errors.NotFound)) {
          throw err;
        }
      }

      const now = new Date().toISOString();
      const collection: CollectionData = {
        id,
        title,
        ...(input.description?.trim() ? { description: input.description.trim() } : {}),
        fields,
        entries: [],
        createdAt: now,
        updatedAt: now,
      };
      await this.writeCollectionAtomic(collection);
      return collection;
    });
  }

  async updateSchema(id: string, input: UpdateCollectionSchemaInput): Promise<CollectionData> {
    return await this.withLock(id, async () => {
      const col = await this.readCollectionRaw(id);
      if (typeof input.title === "string" && input.title.trim()) {
        col.title = input.title.trim();
      }
      if (input.description !== undefined) {
        col.description = input.description.trim() || undefined;
      }
      if (input.fields) {
        col.fields = normalizeFields(input.fields);
      }
      col.updatedAt = new Date().toISOString();
      await this.writeCollectionAtomic(col);
      return col;
    });
  }

  async deleteCollection(id: string): Promise<void> {
    const path = this.resolvePath(id);
    await this.withLock(id, async () => {
      try {
        await Deno.remove(path);
      } catch (err) {
        if (err instanceof Deno.errors.NotFound) {
          throw new Error(`Sammlung '${id}' nicht gefunden.`);
        }
        throw err;
      }
    });
  }

  async queryEntries(id: string, opts: CollectionQueryOptions = {}): Promise<CollectionQueryResult> {
    const col = await this.readCollectionRaw(id);
    let rows = [...col.entries];

    if (opts.query && opts.query.trim()) {
      const q = opts.query.trim().toLowerCase();
      rows = rows.filter((entry) =>
        Object.values(entry.data).some((val) => {
          if (val === undefined || val === null) return false;
          const text = Array.isArray(val) ? val.join(" ") : String(val);
          return text.toLowerCase().includes(q);
        })
      );
    }

    const sortDir = opts.sortDir === "asc" ? 1 : -1;
    const sortBy = opts.sortBy?.trim() || "createdAt";
    rows.sort((a, b) => {
      if (sortBy === "createdAt" || sortBy === "updatedAt") {
        return compareValues(a[sortBy], b[sortBy]) * sortDir;
      }
      return compareValues(a.data[sortBy], b.data[sortBy]) * sortDir;
    });

    const total = rows.length;
    const offset = Math.max(0, opts.offset ?? 0);
    const limit = opts.limit && opts.limit > 0 ? opts.limit : total;
    const paged = rows.slice(offset, offset + limit);

    const { entries: _ignored, ...meta } = col;
    return { collection: meta, total, entries: paged };
  }

  async addEntry(id: string, rawData: Record<string, unknown>): Promise<CollectionEntry> {
    return await this.withLock(id, async () => {
      const col = await this.readCollectionRaw(id);
      const data = validateEntryData(col.fields, rawData);
      const now = new Date().toISOString();
      const entry: CollectionEntry = {
        id: crypto.randomUUID().slice(0, 8),
        data,
        createdAt: now,
        updatedAt: now,
      };
      col.entries.push(entry);
      col.updatedAt = now;
      await this.writeCollectionAtomic(col);
      return entry;
    });
  }

  async updateEntry(
    id: string,
    entryId: string,
    rawData: Record<string, unknown>,
  ): Promise<CollectionEntry> {
    return await this.withLock(id, async () => {
      const col = await this.readCollectionRaw(id);
      const idx = col.entries.findIndex((e) => e.id === entryId);
      if (idx === -1) {
        throw new Error(`Eintrag '${entryId}' nicht gefunden.`);
      }
      const existing = col.entries[idx];
      const data = validateEntryData(col.fields, rawData, existing.data);
      const now = new Date().toISOString();
      const updated: CollectionEntry = {
        ...existing,
        data,
        updatedAt: now,
      };
      col.entries[idx] = updated;
      col.updatedAt = now;
      await this.writeCollectionAtomic(col);
      return updated;
    });
  }

  async deleteEntry(id: string, entryId: string): Promise<void> {
    return await this.withLock(id, async () => {
      const col = await this.readCollectionRaw(id);
      const before = col.entries.length;
      col.entries = col.entries.filter((e) => e.id !== entryId);
      if (col.entries.length === before) {
        throw new Error(`Eintrag '${entryId}' nicht gefunden.`);
      }
      col.updatedAt = new Date().toISOString();
      await this.writeCollectionAtomic(col);
    });
  }

  async exportCsv(id: string): Promise<string> {
    const col = await this.readCollectionRaw(id);
    const headers = col.fields.map((f) => f.key);
    const lines = [headers.join(";")];
    for (const entry of col.entries) {
      lines.push(headers.map((key) => formatCsvCell(entry.data[key])).join(";"));
    }
    return lines.join("\n") + "\n";
  }
}
