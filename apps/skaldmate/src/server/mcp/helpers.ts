/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { MCP_ANNOTATIONS, z } from "@sleipnir/core/mcp";
import { slugifyName } from "../services/storage.ts";

export async function findExistingByIdOrName<T extends { id: string }>(
  idOrName: string | undefined,
  fallbackName: string | undefined,
  prefix: string,
  getById: (id: string) => Promise<T | null>,
  listAll: () => Promise<T[]>,
  getLabel: (item: T) => string,
): Promise<T | null> {
  const candidates = [idOrName, fallbackName].map((s) => s?.trim()).filter((s): s is string => Boolean(s));
  if (candidates.length === 0) return null;

  if (idOrName?.trim()) {
    const direct = await getById(idOrName.trim());
    if (direct) return direct;
  }

  const all = await listAll();
  for (const cand of candidates) {
    const lower = cand.toLowerCase();
    const slug = slugifyName(cand, prefix);
    const match = all.find((item) => item.id === cand || item.id === slug || getLabel(item).trim().toLowerCase() === lower);
    if (match) return match;
  }
  return null;
}

export function normalizeVoiceGender(val: string | null | undefined): "" | "female" | "male" | undefined {
  if (val === undefined || val === null) return undefined;
  const v = val.trim().toLowerCase();
  if (v === "female" || v === "f" || v === "weiblich" || v === "frau") return "female";
  if (v === "male" || v === "m" || v === "männlich" || v === "maennlich" || v === "mann") return "male";
  return "";
}

export function normalizeStringList(val: string | string[] | undefined): string[] | undefined {
  if (val === undefined) return undefined;
  const parts = Array.isArray(val) ? val : val.split(",");
  return Array.from(new Set(parts.map((s) => String(s || "").trim()).filter(Boolean)));
}

export type SkaldAnnotations = (typeof MCP_ANNOTATIONS)[keyof typeof MCP_ANNOTATIONS];

export interface SkaldToolDef<TShape extends z.ZodRawShape = z.ZodRawShape> {
  name: string;
  description: string;
  shape: TShape;
  annotations: SkaldAnnotations;
  mutatesData?: boolean;
  execute: (args: z.infer<z.ZodObject<TShape>>) => Promise<unknown>;
}

export function defineSkaldTool<TShape extends z.ZodRawShape>(def: SkaldToolDef<TShape>): SkaldToolDef<TShape> {
  return def;
}
