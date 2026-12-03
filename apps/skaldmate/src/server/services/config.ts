/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { loadSharedProvidersConfig, resolveSharedEnvValue } from "@sleipnir/core";

export interface ConfigModelItem {
  id: string;
  name: string;
}

export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  textModels?: ConfigModelItem[];
  imageModels?: ConfigModelItem[];
}

export interface SkaldConfigFile {
  providers: ProviderConfig[];
}

export interface ResolvedProvider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  textModels: ConfigModelItem[];
  imageModels: ConfigModelItem[];
}

export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  providerName: string;
  type: "text" | "image";
}

/**
 * Resolves {{ENV_VAR}} placeholders from Deno.env (with .env fallback).
 */
export function resolveEnvValue(value?: string): string {
  return resolveSharedEnvValue(value);
}

/**
 * Loads provider configuration from the central providers.json.
 */
export function loadProviderConfig(configPath?: string): ResolvedProvider[] {
  return loadSharedProvidersConfig({
    configPath,
    envVar: "SKALDMATE_CONFIG_PATH",
    fallbackPath: new URL("../../../providers.json", import.meta.url).pathname,
  }).providers.map((p) => ({
    id: p.id,
    name: p.name,
    baseUrl: p.baseUrl,
    apiKey: p.apiKey,
    textModels: p.textModels,
    imageModels: p.imageModels,
  }));
}

/**
 * Returns flattened list of configured text and image models for ready providers.
 */
export function getAvailableModels(): ModelInfo[] {
  const providers = loadProviderConfig();
  const models: ModelInfo[] = [];

  for (const p of providers) {
    if (!p.apiKey) continue;
    for (const m of p.textModels) {
      models.push({
        id: `${p.id}:${m.id}`,
        name: m.name,
        provider: p.id,
        providerName: p.name,
        type: "text",
      });
    }
    for (const m of p.imageModels) {
      models.push({
        id: `${p.id}:${m.id}`,
        name: m.name,
        provider: p.id,
        providerName: p.name,
        type: "image",
      });
    }
  }

  return models;
}
